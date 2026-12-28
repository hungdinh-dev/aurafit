/**
 * Upper / mid / lower chest share of the chest exercises that have no explicit coefficients in
 * `EXERCISE_HEAD_STIMULUS` (the imported library used to load all three parts equally, a decline
 * press as much on the upper chest as an incline press).
 *
 * Our own rule (not a published table): the bench angle picks one of the patterns already used for
 * the curated exercises. The direction follows EMG work: the upper part peaks near a 30° incline and
 * the mid / lower parts on a flat bench (Rodríguez-Ridao et al. 2020, doi 10.3390/ijerph17197339);
 * studies disagree on the size of the difference.
 */
import type { MuscleHeadCode } from './types';

export type ChestAngle = 'incline' | 'flat' | 'decline';

type ChestHeads = Readonly<Partial<Record<MuscleHeadCode, number>>>;

/** Same numbers as incline_barbell_bench_press, barbell_bench_press and chest_dip. */
export const CHEST_ANGLE_STIMULUS: Readonly<Record<ChestAngle, ChestHeads>> = {
  incline: { chest_upper: 1, chest_middle: 0.6, chest_lower: 0.2 },
  flat: { chest_upper: 0.5, chest_middle: 1, chest_lower: 0.5 },
  decline: { chest_upper: 0.2, chest_middle: 0.6, chest_lower: 1 },
};

/** The name does not tell the angle of these. */
const EXCEPTIONS: Readonly<Record<string, ChestAngle>> = {
  // Feet raised: the body leans head-down like an incline press.
  decline_push_up: 'incline',
  push_ups_with_feet_elevated: 'incline',
  push_ups_with_feet_on_an_exercise_ball: 'incline',
  // Cable pulled from low to high.
  low_cable_crossover: 'incline',
};

/** Bench angle of a chest exercise. Hands-raised ("incline") push-ups stay with the flat pattern. */
export function chestAngle(slug: string): ChestAngle {
  const exception = EXCEPTIONS[slug];
  if (exception) return exception;
  if (/push_?up/.test(slug)) return 'flat';
  if (/(^|_)incline(_|$)/.test(slug)) return 'incline';
  if (/(^|_)decline(_|$)/.test(slug)) return 'decline';
  return 'flat';
}

export function chestHeadStimulus(slug: string): ChestHeads {
  return CHEST_ANGLE_STIMULUS[chestAngle(slug)];
}
