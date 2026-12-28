/**
 * Take back "Xoá set cuối" and "Bỏ bài này" in the live session (UI-07 point 6). Both act at once,
 * without a question, so the undo bar is the safety net. Neither touches logged sets: a done last set
 * and a started exercise cannot be removed, so nothing on the server changes.
 * Pure – unit tested in `__tests__/sessionUndo.test.ts`.
 */
import type { DraftExercise, DraftSet } from './sessionLogic';
import type { SessionOrder } from './sessionOrder';

/** The session without the exercise at `index`; the one before it opens, the rest timer follows its exercise. */
export function withoutExercise<T extends { key: string }>(
  list: readonly T[],
  index: number,
  restIndex: number | null = null
): SessionOrder<T> {
  const exercises = list.filter((_, i) => i !== index);
  const rest =
    restIndex === null || exercises.length === 0
      ? null
      : restIndex > index
        ? restIndex - 1
        : Math.min(restIndex, exercises.length - 1);
  return { exercises, currentIndex: Math.max(0, index - 1), restIndex: rest };
}

/** The removed exercise back at its place and open again; `null` when it is already in the list. */
export function withExerciseBack<T extends { key: string }>(
  list: readonly T[],
  exercise: T,
  index: number,
  restIndex: number | null = null
): SessionOrder<T> | null {
  if (list.some((e) => e.key === exercise.key)) return null;
  const at = Math.min(Math.max(0, index), list.length);
  return {
    exercises: [...list.slice(0, at), exercise, ...list.slice(at)],
    currentIndex: at,
    restIndex: restIndex !== null && restIndex >= at && list.length > 0 ? restIndex + 1 : restIndex,
  };
}

/** The removed last set back at the end, with the load and reps it had. */
export function withSetBack(ex: DraftExercise, set: DraftSet): DraftExercise {
  return { ...ex, sets: [...ex.sets, set] };
}
