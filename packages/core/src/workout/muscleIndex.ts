/**
 * WRK-45 – how the strength of a muscle moves over time, across different exercises.
 *
 * Our own rule (not a published index): every exercise is compared only with its own first value in
 * the range (estimated 1RM, or the top load when no set allows one), and the muscle shows the mean
 * of those changes. An exercise that joins later starts at the level the muscle has that day, so
 * changing exercises does not make the line jump. Unloaded exercises (push-ups) progress in reps and
 * stay out of the percentage: reps and kg are not the same scale.
 */
import { getExercise } from './catalog/exercises';
import { exerciseProgressList, metricValue, setTonnageKg, stimulusOn, type ExerciseProgress } from './report';
import { headStimulus, muscleStimulus } from './stimulus';
import { addDays, startOfWeek, type LocalDate } from '../time/dates';
import { localDate } from '../time/timezone';
import type { MuscleCode, MuscleHeadCode, SetLog } from './types';
import { isEffectiveSet } from './volume';

/** Muscles that can be looked at part by part. Others split their sets evenly over their heads. */
export const MUSCLE_PARTS: Readonly<Partial<Record<MuscleCode, readonly MuscleHeadCode[]>>> = {
  chest: ['chest_upper', 'chest_middle', 'chest_lower'],
};

/** The part an exercise loads most ("incline" → upper chest), null for muscles without parts. */
export function mainPart(slug: string): MuscleHeadCode | null {
  const muscle = getExercise(slug)?.primaryMuscle;
  const parts = muscle ? MUSCLE_PARTS[muscle] : undefined;
  if (!parts) return null;
  const map = headStimulus(slug);
  return parts.reduce((best, p) => ((map.get(p) ?? 0) > (map.get(best) ?? 0) ? p : best));
}

/** Why an exercise is not part of the percentage. */
export type CompareStatus = 'used' | 'one_day' | 'high_reps' | 'unloaded';

/** `used` = at least two days with the same kg-based metric. */
export function compareStatus(e: ExerciseProgress): CompareStatus {
  const { metric } = e.summary;
  if (metric === 'reps' || metric === 'time') return 'unloaded';
  if (e.points.length < 2) return 'one_day';
  return e.points.filter((p) => metricValue(p, metric) !== null).length > 1 ? 'used' : 'high_reps';
}

export interface StrengthPoint {
  date: LocalDate;
  /** Change since the first day, in % (0 on the first day). */
  pct: number;
}

/** Index line of a set of exercises, one point per day one of them was measured. */
export function strengthIndex(exercises: readonly ExerciseProgress[]): StrengthPoint[] {
  const used = exercises.filter((e) => compareStatus(e) === 'used');
  const byDate = new Map<LocalDate, { slug: string; value: number }[]>();
  for (const e of used) {
    for (const p of e.points) {
      const value = metricValue(p, e.summary.metric);
      if (value === null || value <= 0) continue;
      byDate.set(p.date, [...(byDate.get(p.date) ?? []), { slug: e.slug, value }]);
    }
  }
  const state = new Map<string, { first: number; base: number; level: number }>();
  let level = 100;
  return [...byDate.keys()].sort().map((date) => {
    const entering: { slug: string; value: number }[] = [];
    for (const m of byDate.get(date)!) {
      const s = state.get(m.slug);
      if (s) s.level = (s.base * m.value) / s.first;
      else entering.push(m);
    }
    if (state.size > 0) level = [...state.values()].reduce((sum, s) => sum + s.level, 0) / state.size;
    for (const m of entering) state.set(m.slug, { first: m.value, base: level, level });
    return { date, pct: round1(level - 100) };
  });
}

export interface MuscleWeek {
  /** Monday of the week. */
  week: LocalDate;
  /** Effective sets: direct 1, assisting ½ (a part uses its own coefficients). */
  sets: number;
}

export interface MuscleStrength {
  muscle: MuscleCode;
  part: MuscleHeadCode | null;
  points: StrengthPoint[];
  /** Last point of the line, null when nothing can be compared yet. */
  deltaPct: number | null;
  /** Exercises whose main muscle (or part) this is, most trained first. */
  exercises: (ExerciseProgress & { status: CompareStatus })[];
  usedCount: number;
  /** Exercises that only assist: they add sets, not strength. */
  assisting: ExerciseProgress[];
  /** Every week from the first trained one on (none when never trained). */
  weeks: MuscleWeek[];
  tonnageKg: number;
}

export function muscleStrength(
  sets: readonly SetLog[],
  muscle: MuscleCode,
  part: MuscleHeadCode | null,
  range: { from: LocalDate; to: LocalDate },
  timeZone: string,
): MuscleStrength {
  const share = (slug: string): number =>
    !getExercise(slug) ? 0 : part ? stimulusOn(slug, [part]) : (muscleStimulus(slug).get(muscle) ?? 0);
  const related = sets.filter((s) => share(s.exerciseSlug) > 0);
  const list = exerciseProgressList(related, range, timeZone);
  const isMain = (slug: string): boolean =>
    getExercise(slug)?.primaryMuscle === muscle && (part === null || mainPart(slug) === part);
  const exercises = list.filter((e) => isMain(e.slug)).map((e) => ({ ...e, status: compareStatus(e) }));
  const points = strengthIndex(exercises);

  // Whole weeks: the first week of the range is counted from its Monday.
  const byWeek = new Map<LocalDate, number>();
  let tonnageKg = 0;
  for (const s of related) {
    const day = localDate(s.completedAt, timeZone);
    if (!isEffectiveSet(s) || day > range.to || day < startOfWeek(range.from)) continue;
    const week = startOfWeek(day);
    byWeek.set(week, (byWeek.get(week) ?? 0) + share(s.exerciseSlug));
    tonnageKg += setTonnageKg(s) * share(s.exerciseSlug);
  }
  const weeks: MuscleWeek[] = [];
  const first = [...byWeek.keys()].sort()[0];
  if (first) for (let w = first; w <= range.to; w = addDays(w, 7)) weeks.push({ week: w, sets: round1(byWeek.get(w) ?? 0) });

  return {
    muscle,
    part,
    points,
    deltaPct: points.length ? points[points.length - 1]!.pct : null,
    exercises,
    usedCount: exercises.filter((e) => e.status === 'used').length,
    assisting: list.filter((e) => !isMain(e.slug)),
    weeks,
    tonnageKg: round1(tonnageKg),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
