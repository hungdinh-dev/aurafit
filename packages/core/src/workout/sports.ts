/**
 * WRK-24 – sports on training days: which muscles a sport loads and what to do with a planned
 * gym session on the same day. Kept small, explainable and conservative.
 *
 * - Muscle maps: the muscles that do most of the work in each sport (2 = main, 1 = some). Field
 *   and court sports are sprint / jump / change-of-direction work, loading quads, hamstrings,
 *   glutes, calves and adductors; racket sports add the hitting shoulder and forearm; swimming is
 *   mostly lats and shoulders.
 * - Load: intensity × duration, as "session equivalents" (1 ≈ one hard 60-min session).
 *   Intensity factors follow the MET ranges of the Compendium of Physical Activities
 *   (Ainsworth et al. 2011: recreational ≈ 4–5 MET, competitive ≈ 7–10 MET).
 * - Recovery: after a football match, muscle-damage markers and sprint / jump performance take
 *   48–72 h to recover (Nédélec et al. 2012, Sports Med 42:997 "Recovery in soccer, part I") –
 *   the same window as the 72 h base recovery of large leg muscles in our model
 *   (catalog/muscles.ts). So when a hard match and a leg session fall on the same day the match
 *   replaces the session rather than adding to it.
 */
import type { MuscleCode } from './types';
import { getExercise } from './catalog/exercises';

export const SPORT_CODES = [
  'football',
  'badminton',
  'pickleball',
  'tennis',
  'running',
  'swimming',
  'cycling',
  'basketball',
  'other',
] as const;
export type SportCode = (typeof SPORT_CODES)[number];

/** Light cardio + stretching (a "swap" choice, not a sport). */
export const MOBILITY = 'mobility';

export type SportIntensity = 'light' | 'moderate' | 'hard';
export const SPORT_INTENSITIES: readonly SportIntensity[] = ['light', 'moderate', 'hard'];

type Weight = 1 | 2;

/** Muscles a sport loads: 2 = does most of the work, 1 = some work. */
export const SPORT_MUSCLES: Readonly<Record<SportCode, Partial<Record<MuscleCode, Weight>>>> = {
  football: { quads: 2, hamstrings: 2, glutes: 2, calves: 2, adductors: 2, abs: 1, obliques: 1 },
  basketball: { quads: 2, calves: 2, glutes: 2, hamstrings: 1, adductors: 1 },
  running: { quads: 2, calves: 2, hamstrings: 1, glutes: 1 },
  cycling: { quads: 2, glutes: 2, calves: 1, hamstrings: 1 },
  badminton: { quads: 2, calves: 2, glutes: 1, front_delts: 1, side_delts: 1, forearms: 1 },
  tennis: { quads: 2, calves: 2, glutes: 1, front_delts: 1, side_delts: 1, forearms: 1, obliques: 1 },
  pickleball: { quads: 1, calves: 1, front_delts: 1, forearms: 1 },
  swimming: { lats: 2, front_delts: 2, side_delts: 1, rear_delts: 1, triceps: 1, upper_back: 1, chest: 1 },
  other: {},
};

export function isSportCode(value: string): value is SportCode {
  return (SPORT_CODES as readonly string[]).includes(value);
}

/** Muscles the sport loads, main ones first; `mainOnly` keeps weight 2. */
export function sportMuscles(sport: string, mainOnly = false): MuscleCode[] {
  if (!isSportCode(sport)) return [];
  const map = SPORT_MUSCLES[sport];
  const entries = Object.entries(map) as [MuscleCode, Weight][];
  return entries
    .filter(([, w]) => !mainOnly || w === 2)
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m);
}

const INTENSITY_FACTOR: Readonly<Record<SportIntensity, number>> = { light: 0.4, moderate: 0.7, hard: 1 };

/**
 * Load in "session equivalents": intensity factor × duration / 60 min, duration clamped to
 * 15–90 min (a longer game is not counted as more than 1.5 sessions).
 */
export function sportLoad(input: { minutes: number; intensity: SportIntensity }): number {
  const minutes = Math.min(90, Math.max(15, input.minutes));
  return Math.round(INTENSITY_FACTOR[input.intensity] * (minutes / 60) * 100) / 100;
}

export type LoadLevel = 'low' | 'medium' | 'high';

/** < 0.45 low (easy hour), < 0.8 medium, otherwise high (hard hour or longer). */
export function loadLevel(load: number): LoadLevel {
  return load < 0.45 ? 'low' : load < 0.8 ? 'medium' : 'high';
}

/**
 * Hard-set equivalents per muscle (for the recovery model): 6 for main muscles and 3 for the rest
 * at a load of 1 – about what a gym session puts on its main muscles.
 */
export function sportEquivalentSets(input: {
  sport: string;
  minutes: number;
  intensity: SportIntensity;
}): Partial<Record<MuscleCode, number>> {
  if (!isSportCode(input.sport)) return {};
  const load = sportLoad(input);
  const out: Partial<Record<MuscleCode, number>> = {};
  for (const [m, w] of Object.entries(SPORT_MUSCLES[input.sport]) as [MuscleCode, Weight][]) {
    out[m] = Math.round(load * (w === 2 ? 6 : 3));
  }
  return out;
}

/** Primary muscles of a session's exercises (unique, in order). */
export function sessionMuscles(exerciseSlugs: readonly string[]): MuscleCode[] {
  const out: MuscleCode[] = [];
  for (const slug of exerciseSlugs) {
    const m = getExercise(slug)?.primaryMuscle;
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

export type BodyFocus = 'upper' | 'lower' | 'full';

const LOWER: ReadonlySet<MuscleCode> = new Set<MuscleCode>(['quads', 'hamstrings', 'glutes', 'calves', 'adductors']);
const CORE: ReadonlySet<MuscleCode> = new Set<MuscleCode>(['abs', 'obliques', 'lower_back']);

/** Upper / lower / full body from a session's primary muscles (core muscles are neutral). */
export function bodyFocus(muscles: readonly MuscleCode[]): BodyFocus {
  const limbs = muscles.filter((m) => !CORE.has(m));
  if (limbs.length === 0) return 'full';
  const lower = limbs.filter((m) => LOWER.has(m)).length;
  const share = lower / limbs.length;
  return share >= 0.7 ? 'lower' : share <= 0.3 ? 'upper' : 'full';
}

/** How a planned session is handled on a day with a sport. */
export type SessionHandling = 'replace' | 'shift' | 'lighter' | 'keep';

export interface HandlingSuggestion {
  recommended: SessionHandling;
  /** Share (0–1) of the session's primary muscles that the sport loads heavily; null = unknown. */
  overlap: number | null;
  /** Session muscles the sport loads heavily. */
  sharedMuscles: MuscleCode[];
  load: number;
  level: LoadLevel;
  /** The next day's session also trains what the sport loaded hard. */
  nextDayConflict: boolean;
}

/** At least this share of a session's muscles hit hard by the sport counts as "the same muscles". */
export const OVERLAP_THRESHOLD = 0.3;

function overlapOf(sport: string, muscles: readonly MuscleCode[]): { overlap: number | null; shared: MuscleCode[] } {
  if (!isSportCode(sport) || sport === 'other' || muscles.length === 0) return { overlap: null, shared: [] };
  const main = new Set(sportMuscles(sport, true));
  const shared = muscles.filter((m) => main.has(m));
  return { overlap: shared.length / muscles.length, shared };
}

/**
 * What to do with the planned session when a sport falls on the same day:
 * - different muscles → keep the session;
 * - same muscles: hard (high load) → the sport replaces the session; medium → move the session
 *   one training day later; light → keep it but lighter;
 * - unknown sport ("other"): keep after an easy game, otherwise train lighter.
 * With no planned session there is nothing to handle (`keep`).
 */
export function suggestHandling(input: {
  sport: string;
  minutes: number;
  intensity: SportIntensity;
  /** Primary muscles of the session planned that day; null / [] = no session. */
  sessionMuscles: readonly MuscleCode[] | null;
  /** Primary muscles of the session planned the next day, if any. */
  nextDayMuscles?: readonly MuscleCode[] | null;
}): HandlingSuggestion {
  const load = sportLoad(input);
  const level = loadLevel(load);
  const next = overlapOf(input.sport, input.nextDayMuscles ?? []);
  const nextDayConflict = level !== 'low' && next.overlap !== null && next.overlap >= OVERLAP_THRESHOLD;
  const muscles = input.sessionMuscles ?? [];
  if (muscles.length === 0) {
    return { recommended: 'keep', overlap: null, sharedMuscles: [], load, level, nextDayConflict };
  }
  const { overlap, shared } = overlapOf(input.sport, muscles);
  let recommended: SessionHandling;
  if (overlap === null) recommended = level === 'low' ? 'keep' : 'lighter';
  else if (overlap < OVERLAP_THRESHOLD) recommended = 'keep';
  else recommended = level === 'high' ? 'replace' : level === 'medium' ? 'shift' : 'lighter';
  return { recommended, overlap, sharedMuscles: shared, load, level, nextDayConflict };
}
