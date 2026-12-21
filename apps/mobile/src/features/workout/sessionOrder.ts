/**
 * Reorder the live session (WRK-34, board 6c): the exercises not started yet can be dragged into
 * another order. Only today's running session changes; the program and the schedule stay.
 * Exercises up to the open one (and the one the rest timer leads to) keep their place, so logged
 * sets, pending set saves and the rest timer keep pointing at the right exercise.
 * Pure – unit tested in `__tests__/sessionOrder.test.ts`.
 */

/** What the order rules read of an exercise (a `DraftExercise` fits). */
type Ordered = { sets: readonly { done: boolean }[] };

/** First index that may move: after the last started exercise, the open one and the rest target. */
export function firstMovableIndex(
  list: readonly Ordered[],
  currentIndex: number,
  restIndex: number | null = null
): number {
  let last = Math.max(currentIndex, restIndex ?? -1);
  list.forEach((e, i) => {
    if (e.sets.some((s) => s.done)) last = Math.max(last, i);
  });
  return Math.max(0, last + 1);
}

/** The exercise at `i` shows the ⋮⋮ grip. */
export function canMoveExercise(
  list: readonly Ordered[],
  i: number,
  currentIndex: number,
  restIndex: number | null = null
): boolean {
  return i >= firstMovableIndex(list, currentIndex, restIndex) && i < list.length;
}

/**
 * `list` with the exercise at `from` moved to `to`, kept inside the movable part; `null` when
 * nothing changes (a locked exercise, or the same place after clamping).
 */
export function movePendingExercise<T extends Ordered>(
  list: readonly T[],
  from: number,
  to: number,
  currentIndex: number,
  restIndex: number | null = null
): T[] | null {
  const first = firstMovableIndex(list, currentIndex, restIndex);
  if (from < first || from >= list.length) return null;
  const target = Math.min(list.length - 1, Math.max(first, to));
  if (target === from) return null;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(target, 0, moved!);
  return next;
}
