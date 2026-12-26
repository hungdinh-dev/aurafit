/**
 * WRK-40 – a program the user composes: one session per type (Push, Pull, Legs, Upper,
 * Lower, and on request Full Body, Chest, Back, Shoulders, Arms, Glutes, Core) with its exercises
 * and fixed loads, laid on the chosen weekdays and repeated for a block.
 *
 * Our own rules (not from a source): the default layout per number of days (`PERSONAL_LAYOUTS`), the
 * way a finished workout becomes a plan (`plannedFromSets`), and the block length of 8 weeks with a
 * deload every 5th week, the same as the 5-day template (`ppl_upper_lower`). Deload content follows
 * `deloadExercise`.
 */
import { getExercise } from './catalog/exercises';
import type { PlannedExercise } from './backup';
import { deloadExercise, type GeneratedProgram, type GeneratedWeek } from './generator';
import { normalizeWeekdays } from './suggest';
import type { GoalType, ProgramSplit, SetLog } from './types';

/** Always part of the setup. */
export const BASE_SPLITS = ['push', 'pull', 'legs', 'upper', 'lower'] as const;
/** Added by the user when needed. */
export const EXTRA_SPLITS = ['full', 'chest', 'back', 'shoulders', 'arms', 'glutes', 'core'] as const;
/** The index of a type is saved as `rotation_index`: only append. */
export const PERSONAL_SPLITS = [...BASE_SPLITS, ...EXTRA_SPLITS] as const;
export type PersonalSplit = (typeof PERSONAL_SPLITS)[number];

/** `programs.generator_version` of a program composed by the user. */
export const PERSONAL_VERSION = 'personal-1';
export const PERSONAL_WEEKS = 8;
export const PERSONAL_DELOAD_EVERY = 5;

/** Sessions in weekday order for 1 … 7 training days. */
export const PERSONAL_LAYOUTS: Readonly<Record<number, readonly PersonalSplit[]>> = {
  1: ['upper'],
  2: ['upper', 'lower'],
  3: ['push', 'pull', 'legs'],
  4: ['upper', 'lower', 'upper', 'lower'],
  5: ['push', 'pull', 'legs', 'upper', 'lower'],
  6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
  7: ['push', 'pull', 'legs', 'push', 'pull', 'legs', 'upper'],
};

/** Default session of each training weekday (1 = Monday … 7 = Sunday). */
export function layoutPersonalWeek(weekdays: readonly number[]): Record<number, PersonalSplit> {
  const days = normalizeWeekdays(weekdays);
  const layout = PERSONAL_LAYOUTS[days.length] ?? [];
  return Object.fromEntries(days.map((d, i) => [d, layout[i]!] as const));
}

/** What saving a program needs; both a generated and a personal program have it. */
export type ProgramDraft = Pick<
  GeneratedProgram,
  'goalType' | 'split' | 'daysPerWeek' | 'sessionMinutes' | 'scheduleMode' | 'totalWeeks' | 'generatorVersion' | 'weeks'
>;

export interface PersonalDay {
  /** 1 = Monday … 7 = Sunday. */
  dayOfWeek: number;
  split: PersonalSplit;
  exercises: readonly PlannedExercise[];
}

/** The composed week repeated for the block. Days without exercises are left out. */
export function buildPersonalProgram(input: {
  days: readonly PersonalDay[];
  goal: GoalType;
  sessionMinutes: number;
  totalWeeks?: number;
}): ProgramDraft {
  const days = input.days.filter((d) => d.exercises.length > 0).sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  const totalWeeks = input.totalWeeks ?? PERSONAL_WEEKS;
  const weeks: GeneratedWeek[] = Array.from({ length: totalWeeks }, (_, w) => {
    const weekNo = w + 1;
    const isDeload = weekNo % PERSONAL_DELOAD_EVERY === 0;
    return {
      weekNo,
      isDeload,
      sessions: days.map((d, i) => ({
        weekNo,
        sessionNo: i + 1,
        // Fixed per split, so the same session on two days shares one index and one name.
        rotationIndex: PERSONAL_SPLITS.indexOf(d.split),
        code: d.split,
        dayOfWeek: d.dayOfWeek,
        isDeload,
        exercises: d.exercises.map((e, k) => {
          const x = { ...e, sortOrder: k + 1 };
          return isDeload ? deloadExercise(x) : x;
        }),
      })),
    };
  });
  const split: ProgramSplit = days.some((d) => d.split === 'push' || d.split === 'pull' || d.split === 'legs')
    ? 'ppl'
    : days.length > 0 && days.every((d) => d.split === 'full')
      ? 'full_body'
      : 'upper_lower';
  return {
    goalType: input.goal,
    split,
    daysPerWeek: days.length,
    sessionMinutes: input.sessionMinutes,
    scheduleMode: 'weekday',
    totalWeeks,
    generatorVersion: PERSONAL_VERSION,
    weeks,
  };
}

/** Whether the exercise takes a load the user can fix (not bodyweight, band or timed). */
export function isLoadable(slug: string): boolean {
  const ex = getExercise(slug);
  return !!ex && ex.equipment !== 'bodyweight' && ex.loadStepKg !== null;
}

/** Loadable exercises that still have no fixed load. */
export function missingLoads(exercises: readonly PlannedExercise[]): number {
  return exercises.filter((e) => isLoadable(e.exerciseSlug) && e.targetLoadKg === null).length;
}

/** Fills the empty loads from `loads` (kg by exercise); loads already set are kept. */
export function fillLoads(exercises: readonly PlannedExercise[], loads: Readonly<Record<string, number>>): PlannedExercise[] {
  return exercises.map((e) => {
    const kg = loads[e.exerciseSlug];
    return e.targetLoadKg === null && kg !== undefined && kg > 0 && isLoadable(e.exerciseSlug) ? { ...e, targetLoadKg: kg } : { ...e };
  });
}

const MAX_SETS = 10;

/** The load used in most sets; the heavier one when two are used equally often. */
function usualLoad(sets: readonly SetLog[]): number | null {
  const count = new Map<number, number>();
  for (const s of sets) if (s.loadKg !== null && s.loadKg !== undefined && s.loadKg > 0) count.set(s.loadKg, (count.get(s.loadKg) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}

/**
 * The exercises of one finished workout as a plan, in the order they were trained: the working sets
 * done, the load used most often, and the exercise's usual rep range (the reps done when every set
 * fell outside it).
 */
export function plannedFromSets(sets: readonly SetLog[]): PlannedExercise[] {
  const bySlug = new Map<string, SetLog[]>();
  for (const s of [...sets].sort((a, b) => (a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : 0))) {
    if (s.isWarmup || !getExercise(s.exerciseSlug)) continue;
    bySlug.set(s.exerciseSlug, [...(bySlug.get(s.exerciseSlug) ?? []), s]);
  }
  return [...bySlug].map(([slug, logs], i) => {
    const ex = getExercise(slug)!;
    const reps = logs.map((s) => s.reps ?? 0).filter((r) => r > 0);
    const outside = reps.length > 0 && reps.every((r) => r < ex.defaultRepMin || r > ex.defaultRepMax);
    return {
      exerciseSlug: slug,
      sortOrder: i + 1,
      // Left and right are logged apart: a one-arm set counts once.
      sets: Math.min(MAX_SETS, Math.max(1, new Set(logs.map((s) => s.setNo ?? s.completedAt)).size)),
      repMin: outside ? Math.min(...reps) : ex.defaultRepMin,
      repMax: outside ? Math.max(...reps) : ex.defaultRepMax,
      targetRir: 2,
      restSec: ex.defaultRestSec,
      targetLoadKg: isLoadable(slug) ? usualLoad(logs) : null,
      backupExerciseSlug: null,
      isExtra: false,
    };
  });
}
