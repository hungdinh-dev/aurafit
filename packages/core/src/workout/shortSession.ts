/**
 * WRK-03 – the 20-minute version of a planned session, offered in the morning check-in to someone who
 * is tired: a little of the session beats none of it.
 *
 * Compound lifts first, and a warm-up with the first lift instead of a general one, follow Iversen et
 * al. 2021 ("No Time to Lift?", Sports Med 51:2079–2095). The recipe (sets, rest, number of exercises,
 * seconds per set and per change) is our own rule.
 */
import type { PlannedExercise } from './backup';
import { getExercise } from './catalog/exercises';
import { SET_WORK_SEC } from './generator';
import type { Mechanic } from './types';

export const SHORT_SESSION_MIN = 20;
const MAX_SETS = 2;
const MAX_REST_SEC: Readonly<Record<Mechanic, number>> = { compound: 90, isolation: 60 };
const EXERCISE_COUNT = { min: 2, max: 4 } as const;
const WARMUP_SEC = 3 * 60;
const CHANGE_SEC = 45;

/**
 * `exercises`: the session as planned; extras and unknown exercises are not part of it. Load, reps and
 * effort stay as planned. `minutes` in the answer is the estimate, `leftOut` what is dropped today.
 */
export function shortSession(
  exercises: readonly PlannedExercise[],
  minutes: number = SHORT_SESSION_MIN,
): { exercises: PlannedExercise[]; minutes: number; leftOut: string[] } {
  const planned = exercises
    .flatMap((e) => {
      const mechanic = getExercise(e.exerciseSlug)?.mechanic;
      return mechanic && !e.isExtra ? [{ ...e, mechanic }] : [];
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const compoundFirst = [...planned.filter((e) => e.mechanic === 'compound'), ...planned.filter((e) => e.mechanic !== 'compound')];

  const kept: PlannedExercise[] = [];
  let sec = WARMUP_SEC;
  for (const { mechanic, ...e } of compoundFirst) {
    const sets = Math.min(e.sets, MAX_SETS);
    const restSec = Math.min(e.restSec, MAX_REST_SEC[mechanic]);
    const more = sets * SET_WORK_SEC + (sets - 1) * restSec + (kept.length > 0 ? CHANGE_SEC : 0);
    const fits = sec + more <= minutes * 60;
    if (kept.length >= EXERCISE_COUNT.max || (kept.length >= EXERCISE_COUNT.min && !fits)) continue;
    kept.push({ ...e, sets, restSec, sortOrder: kept.length + 1 });
    sec += more;
  }
  return {
    exercises: kept,
    minutes: kept.length > 0 ? Math.round(sec / 60) : 0,
    leftOut: planned.map((e) => e.exerciseSlug).filter((slug) => !kept.some((k) => k.exerciseSlug === slug)),
  };
}
