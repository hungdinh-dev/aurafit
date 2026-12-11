/**
 * Training reports (WRK-12 muscle map filters, strength progress report): what was trained for a
 * muscle in a day / week / month, and how loads and estimated 1RMs moved over time.
 * Pure functions over logged sets; local dates come from the caller's time zone.
 */
import { getExercise } from './catalog/exercises';
import { MUSCLE_HEADS_BY_MUSCLE } from './catalog/muscles';
import { estimateOneRm } from './oneRm';
import { headStimulus } from './stimulus';
import { addDays, datesBetween, diffDays, monthRange, startOfWeek, type LocalDate } from '../time/dates';
import { localDate } from '../time/timezone';
import type { MuscleCode, MuscleHeadCode, SetLog } from './types';

// ---------------------------------------------------------------------------------------------
// Periods

export type PeriodKind = 'day' | 'week' | 'month';

export interface Period {
  kind: PeriodKind;
  /** First day (inclusive). */
  start: LocalDate;
  /** Last day (inclusive). */
  end: LocalDate;
}

/** The day, Monday–Sunday week or calendar month containing `anchor`. */
export function periodOf(kind: PeriodKind, anchor: LocalDate): Period {
  if (kind === 'day') return { kind, start: anchor, end: anchor };
  if (kind === 'week') {
    const start = startOfWeek(anchor);
    return { kind, start, end: addDays(start, 6) };
  }
  const m = monthRange(anchor);
  return { kind, start: m.start, end: m.end };
}

/** Previous (`delta` < 0) or next period of the same kind. */
export function shiftPeriod(period: Period, delta: number): Period {
  if (period.kind === 'day') return periodOf('day', addDays(period.start, delta));
  if (period.kind === 'week') return periodOf('week', addDays(period.start, 7 * delta));
  let anchor = period.start;
  for (let i = 0; i < Math.abs(delta); i++) {
    const month = periodOf('month', anchor);
    anchor = delta < 0 ? addDays(month.start, -1) : addDays(month.end, 1);
  }
  return periodOf('month', anchor);
}

export function periodContains(period: Period, date: LocalDate): boolean {
  return date >= period.start && date <= period.end;
}

/** Days from `period.start` to `today` (inclusive) – how far back data must be loaded. */
export function daysBackTo(period: Period, today: LocalDate): number {
  return Math.max(1, diffDays(period.start, today) + 1);
}

// ---------------------------------------------------------------------------------------------
// Muscle activity (map: tap a muscle → what was trained in the period)

/** A working set: not a warm-up, and a left/right pair counts once (logged on the left row). */
export function isWorkingSet(set: SetLog): boolean {
  return !set.isWarmup && set.side !== 'right';
}

/** External load + added load (kg), or null for an unloaded bodyweight set. */
export function setLoadKg(set: SetLog): number | null {
  const load = (set.loadKg ?? 0) + (set.addedLoadKg ?? 0);
  return load > 0 ? load : null;
}

/** Load × reps of a set (0 when unloaded or no reps). */
export function setTonnageKg(set: SetLog): number {
  const load = setLoadKg(set);
  return load !== null && set.reps ? load * set.reps : 0;
}

/** Largest stimulus an exercise gives to any of `heads` (0 = it doesn't train them). */
export function stimulusOn(slug: string, heads: readonly MuscleHeadCode[]): number {
  if (!getExercise(slug)) return 0;
  const map = headStimulus(slug);
  let best = 0;
  for (const h of heads) best = Math.max(best, map.get(h) ?? 0);
  return best;
}

export interface ExerciseActivity {
  slug: string;
  /** Working sets logged. */
  sets: number;
  reps: number;
  tonnageKg: number;
  /** Heaviest working load (kg), null if all sets were unloaded. */
  bestLoadKg: number | null;
  bestOneRmKg: number | null;
  /** 1 = primary mover, 0.5 = secondary, explicit head coefficients otherwise. */
  stimulus: number;
  days: number;
  lastAt: string;
}

export interface ActivityBucket {
  /** First day of the bucket. */
  date: LocalDate;
  /** Stimulus-weighted sets. */
  sets: number;
}

export interface MuscleActivity {
  /** Distinct training sessions that hit the heads. */
  sessions: number;
  trainingDays: number;
  /** Stimulus-weighted working sets (primary 1, secondary 0.5) – comparable with weekly targets. */
  weightedSets: number;
  /** Working sets of every exercise that trains the heads. */
  workingSets: number;
  tonnageKg: number;
  exercises: ExerciseActivity[];
  /** One bucket per day (day / week) or per week (month). */
  buckets: ActivityBucket[];
  lastAt: string | null;
}

/** What was trained for `heads` in `period` (sets logged in other days are ignored). */
export function muscleActivity(
  sets: readonly SetLog[],
  heads: readonly MuscleHeadCode[],
  period: Period,
  timeZone: string,
): MuscleActivity {
  const bucketStart = (d: LocalDate): LocalDate => (period.kind === 'month' ? maxDate(startOfWeek(d), period.start) : d);
  const bucketDates =
    period.kind === 'month'
      ? datesBetween(period.start, period.end).filter((d, i) => i === 0 || startOfWeek(d) === d)
      : datesBetween(period.start, period.end);
  const buckets = new Map<LocalDate, number>(bucketDates.map((d) => [d, 0]));
  const byExercise = new Map<string, ExerciseActivity & { dayset: Set<LocalDate> }>();
  const sessions = new Set<string>();
  const days = new Set<LocalDate>();
  let weighted = 0;
  let working = 0;
  let tonnage = 0;
  let lastAt: string | null = null;

  for (const set of sets) {
    if (!isWorkingSet(set)) continue;
    const date = localDate(set.completedAt, timeZone);
    if (!periodContains(period, date)) continue;
    const stim = stimulusOn(set.exerciseSlug, heads);
    if (stim <= 0) continue;
    const ton = setTonnageKg(set);
    weighted += stim;
    working += 1;
    tonnage += ton;
    days.add(date);
    sessions.add(set.sessionId ?? date);
    if (!lastAt || set.completedAt > lastAt) lastAt = set.completedAt;
    const b = bucketStart(date);
    buckets.set(b, (buckets.get(b) ?? 0) + stim);

    const load = setLoadKg(set);
    const oneRm = load !== null && set.reps ? estimateOneRm(load, set.reps) : null;
    const prev = byExercise.get(set.exerciseSlug);
    if (!prev) {
      byExercise.set(set.exerciseSlug, {
        slug: set.exerciseSlug,
        sets: 1,
        reps: set.reps ?? 0,
        tonnageKg: ton,
        bestLoadKg: load,
        bestOneRmKg: oneRm,
        stimulus: stim,
        days: 1,
        lastAt: set.completedAt,
        dayset: new Set([date]),
      });
    } else {
      prev.sets += 1;
      prev.reps += set.reps ?? 0;
      prev.tonnageKg += ton;
      prev.bestLoadKg = maxOrNull(prev.bestLoadKg, load);
      prev.bestOneRmKg = maxOrNull(prev.bestOneRmKg, oneRm);
      prev.dayset.add(date);
      prev.days = prev.dayset.size;
      if (set.completedAt > prev.lastAt) prev.lastAt = set.completedAt;
    }
  }

  const exercises = [...byExercise.values()]
    .map(({ dayset: _d, ...e }) => ({ ...e, tonnageKg: round1(e.tonnageKg) }))
    .sort((a, b) => b.stimulus * b.sets - a.stimulus * a.sets || b.tonnageKg - a.tonnageKg);
  return {
    sessions: sessions.size,
    trainingDays: days.size,
    weightedSets: round1(weighted),
    workingSets: working,
    tonnageKg: round1(tonnage),
    exercises,
    buckets: bucketDates.map((date) => ({ date, sets: round1(buckets.get(date) ?? 0) })),
    lastAt,
  };
}

/** Stimulus-weighted sets per head in a period (map colouring for the selected period). */
export function headSetsInPeriod(
  sets: readonly SetLog[],
  period: Period,
  timeZone: string,
): Record<MuscleHeadCode, number> {
  const out = {} as Record<MuscleHeadCode, number>;
  for (const heads of Object.values(MUSCLE_HEADS_BY_MUSCLE)) for (const h of heads) out[h] = 0;
  for (const set of sets) {
    if (!isWorkingSet(set) || !getExercise(set.exerciseSlug)) continue;
    if (!periodContains(period, localDate(set.completedAt, timeZone))) continue;
    for (const [h, v] of headStimulus(set.exerciseSlug)) out[h] += v;
  }
  for (const h of Object.keys(out) as MuscleHeadCode[]) out[h] = round1(out[h]);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Strength progress (report: how much each exercise / muscle went up over time)

export type ProgressMetric = 'one_rm' | 'load' | 'reps' | 'time';

export interface ExercisePoint {
  date: LocalDate;
  /** Heaviest working load of the day (kg). */
  topLoadKg: number | null;
  /** Best estimated 1RM of the day (sets ≤ 10 reps). */
  oneRmKg: number | null;
  /** Most reps in one working set. */
  bestReps: number | null;
  /** Longest hold (s) for time-measured moves. */
  bestTimeSec: number | null;
  sets: number;
  tonnageKg: number;
}

/** One point per training day of an exercise, oldest first. */
export function exercisePoints(sets: readonly SetLog[], slug: string, timeZone: string): ExercisePoint[] {
  const byDay = new Map<LocalDate, ExercisePoint>();
  for (const set of sets) {
    if (set.exerciseSlug !== slug || !isWorkingSet(set)) continue;
    const date = localDate(set.completedAt, timeZone);
    const load = setLoadKg(set);
    const oneRm = load !== null && set.reps ? estimateOneRm(load, set.reps) : null;
    const p = byDay.get(date) ?? {
      date,
      topLoadKg: null,
      oneRmKg: null,
      bestReps: null,
      bestTimeSec: null,
      sets: 0,
      tonnageKg: 0,
    };
    p.topLoadKg = maxOrNull(p.topLoadKg, load);
    p.oneRmKg = maxOrNull(p.oneRmKg, oneRm);
    p.bestReps = maxOrNull(p.bestReps, set.reps ?? null);
    p.bestTimeSec = maxOrNull(p.bestTimeSec, set.durationSec ?? null);
    p.sets += 1;
    p.tonnageKg = round1(p.tonnageKg + setTonnageKg(set));
    byDay.set(date, p);
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The metric that tracks progress for these points: 1RM > top load > reps > hold time. */
export function progressMetric(points: readonly ExercisePoint[], slug?: string): ProgressMetric {
  if (points.some((p) => p.oneRmKg !== null)) return 'one_rm';
  if (points.some((p) => p.topLoadKg !== null)) return 'load';
  const measure = slug ? getExercise(slug)?.measure : undefined;
  if (measure === 'time' || (points.every((p) => p.bestReps === null) && points.some((p) => p.bestTimeSec !== null))) return 'time';
  return 'reps';
}

export function metricValue(p: ExercisePoint, metric: ProgressMetric): number | null {
  return metric === 'one_rm' ? p.oneRmKg : metric === 'load' ? p.topLoadKg : metric === 'reps' ? p.bestReps : p.bestTimeSec;
}

export interface ProgressSummary {
  metric: ProgressMetric;
  first: number | null;
  last: number | null;
  best: number | null;
  /** last − first (kg, reps or s). */
  delta: number | null;
  /** delta ÷ first, in %. */
  deltaPct: number | null;
  /** Top-load change (kg), shown next to the 1RM change. */
  loadDeltaKg: number | null;
  sessions: number;
  tonnageKg: number;
}

export function summarizeProgress(points: readonly ExercisePoint[], slug?: string): ProgressSummary {
  const metric = progressMetric(points, slug);
  const vals = points.map((p) => metricValue(p, metric)).filter((v): v is number => v !== null);
  const loads = points.map((p) => p.topLoadKg).filter((v): v is number => v !== null);
  const first = vals[0] ?? null;
  const last = vals.length ? (vals[vals.length - 1] as number) : null;
  const delta = first !== null && last !== null && vals.length > 1 ? round1(last - first) : null;
  return {
    metric,
    first,
    last,
    best: vals.length ? Math.max(...vals) : null,
    delta,
    deltaPct: delta !== null && first ? round1((delta / first) * 100) : null,
    loadDeltaKg: loads.length > 1 ? round1((loads[loads.length - 1] as number) - (loads[0] as number)) : null,
    sessions: points.length,
    tonnageKg: round1(points.reduce((s, p) => s + p.tonnageKg, 0)),
  };
}

export interface ExerciseProgress {
  slug: string;
  points: ExercisePoint[];
  summary: ProgressSummary;
}

/** Every exercise logged in [from, to] (local dates) with its progress, most trained first. */
export function exerciseProgressList(
  sets: readonly SetLog[],
  range: { from: LocalDate; to: LocalDate },
  timeZone: string,
): ExerciseProgress[] {
  const inRange = sets.filter((s) => {
    const d = localDate(s.completedAt, timeZone);
    return d >= range.from && d <= range.to && !!getExercise(s.exerciseSlug);
  });
  const slugs = [...new Set(inRange.map((s) => s.exerciseSlug))];
  return slugs
    .map((slug) => {
      const points = exercisePoints(inRange, slug, timeZone);
      return { slug, points, summary: summarizeProgress(points, slug) };
    })
    .filter((e) => e.points.length > 0)
    .sort((a, b) => b.summary.sessions - a.summary.sessions || b.summary.tonnageKg - a.summary.tonnageKg);
}

export interface WeekVolume {
  /** Monday of the week. */
  week: LocalDate;
  /** Stimulus-weighted working sets. */
  sets: number;
  tonnageKg: number;
}

export interface MuscleProgress {
  muscle: MuscleCode;
  weeks: WeekVolume[];
  /** Exercises whose primary muscle is this one, with their progress. */
  exercises: ExerciseProgress[];
  /** Mean 1RM / load change of those exercises (%), null without two sessions of any. */
  avgDeltaPct: number | null;
  totalSets: number;
  totalTonnageKg: number;
}

/** Weekly volume and strength change of one muscle over [from, to]. */
export function muscleProgress(
  sets: readonly SetLog[],
  muscle: MuscleCode,
  range: { from: LocalDate; to: LocalDate },
  timeZone: string,
): MuscleProgress {
  const heads = MUSCLE_HEADS_BY_MUSCLE[muscle];
  const firstWeek = startOfWeek(range.from);
  const weeks: WeekVolume[] = [];
  for (let w = firstWeek; w <= range.to; w = addDays(w, 7)) weeks.push({ week: w, sets: 0, tonnageKg: 0 });
  const index = new Map(weeks.map((w, i) => [w.week, i]));
  let totalSets = 0;
  let totalTonnage = 0;
  for (const set of sets) {
    if (!isWorkingSet(set)) continue;
    const d = localDate(set.completedAt, timeZone);
    if (d < range.from || d > range.to) continue;
    const stim = stimulusOn(set.exerciseSlug, heads);
    if (stim <= 0) continue;
    const i = index.get(startOfWeek(d));
    const ton = setTonnageKg(set) * stim;
    if (i !== undefined) {
      const w = weeks[i] as WeekVolume;
      w.sets += stim;
      w.tonnageKg += ton;
    }
    totalSets += stim;
    totalTonnage += ton;
  }
  const exercises = exerciseProgressList(sets, range, timeZone).filter(
    (e) => getExercise(e.slug)?.primaryMuscle === muscle,
  );
  const pcts = exercises.map((e) => e.summary.deltaPct).filter((v): v is number => v !== null);
  return {
    muscle,
    weeks: weeks.map((w) => ({ ...w, sets: round1(w.sets), tonnageKg: round1(w.tonnageKg) })),
    exercises,
    avgDeltaPct: pcts.length ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
    totalSets: round1(totalSets),
    totalTonnageKg: round1(totalTonnage),
  };
}

// ---------------------------------------------------------------------------------------------

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function maxOrNull(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

function maxDate(a: LocalDate, b: LocalDate): LocalDate {
  return a > b ? a : b;
}
