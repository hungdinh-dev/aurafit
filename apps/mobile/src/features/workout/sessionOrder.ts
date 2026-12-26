/**
 * Reorder the live session (WRK-34, board 6c): every exercise without a logged set can be dragged
 * into another order, the open one included (PO 26/12: "Incline Bench" could not go first because
 * the open exercise kept its place). Only today's running session changes; the program and the
 * schedule stay. Exercises already done at the top of the list stay on top.
 * The open exercise and the rest timer's target are stored as indexes, so a move remaps them.
 * Pure – unit tested in `__tests__/sessionOrder.test.ts`.
 */

/** What the order rules read of an exercise (a `DraftExercise` fits). */
type Ordered = { key: string; sets: readonly { done: boolean }[] };

const started = (e: Ordered | undefined) => !!e && e.sets.some((s) => s.done);

/** First place a pending exercise can take: right after the started ones that open the list. */
export function firstMovableIndex(list: readonly Ordered[]): number {
  const i = list.findIndex((e) => !started(e));
  return i < 0 ? list.length : i;
}

/** The exercise at `i` shows the ⋮⋮ grip: nothing logged yet. */
export function canMoveExercise(list: readonly Ordered[], i: number): boolean {
  return i >= 0 && i < list.length && !started(list[i]);
}

/**
 * Where an index into `before` points after the move. It follows its exercise, except when that
 * was the next one to do (first pending): then the exercise now first in line takes over.
 */
function remap(before: readonly Ordered[], after: readonly Ordered[], index: number): number {
  const ex = before[index];
  if (!ex) return index;
  if (index === firstMovableIndex(before)) return firstMovableIndex(after);
  return after.findIndex((e) => e.key === ex.key);
}

export interface SessionOrder<T> {
  exercises: T[];
  currentIndex: number;
  restIndex: number | null;
}

/**
 * The session with the exercise at `from` moved to `to` (not above the started ones on top);
 * `null` when nothing changes (a started exercise, or the same place after clamping).
 */
export function movePendingExercise<T extends Ordered>(
  list: readonly T[],
  from: number,
  to: number,
  currentIndex: number,
  restIndex: number | null = null
): SessionOrder<T> | null {
  if (!canMoveExercise(list, from)) return null;
  const target = Math.min(list.length - 1, Math.max(firstMovableIndex(list), to));
  if (target === from) return null;
  const exercises = [...list];
  const [moved] = exercises.splice(from, 1);
  exercises.splice(target, 0, moved!);
  return {
    exercises,
    currentIndex: remap(list, exercises, currentIndex),
    restIndex: restIndex === null ? null : remap(list, exercises, restIndex),
  };
}
