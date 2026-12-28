/**
 * Exercise trend (WRK-43): one exercise's progress as a line, one point per training day, week or
 * month. Loads, 1RM, reps and hold time take the best of the period; volume adds up.
 */
import { getExercise } from './catalog/exercises';
import { metricValue, periodOf, progressMetric, shiftPeriod, type ExercisePoint, type Period, type PeriodKind, type ProgressMetric } from './report';
import { addDays, type LocalDate } from '../time/dates';

export type TrendMetric = ProgressMetric | 'tonnage';

export interface TrendPoint {
  period: Period;
  /** Place on the time axis: the training day, or the first day of the week / month. */
  date: LocalDate;
  value: number;
  /** Day the best value was reached (the latest one when repeated); null for volume, which adds up. */
  bestOn: LocalDate | null;
  /** Training days and working sets in the period. */
  days: number;
  sets: number;
}

/** What each view looks back on: days = 3 months, weeks = 26 weeks, months = 12 months. */
export function trendWindow(kind: PeriodKind, today: LocalDate): { from: LocalDate; to: LocalDate } {
  if (kind === 'day') return { from: addDays(today, -91), to: today };
  return { from: shiftPeriod(periodOf(kind, today), kind === 'week' ? -25 : -11).start, to: today };
}

/**
 * Numbers worth charting for an exercise, main one first. Loaded moves lead with the heaviest load
 * (what was really lifted); 1RM stays listed even when no set of 1–10 reps allows an estimate.
 */
export function trendMetrics(points: readonly ExercisePoint[], slug?: string): TrendMetric[] {
  if (!points.some((p) => p.topLoadKg !== null)) return [progressMetric(points, slug)];
  const timed = (slug ? getExercise(slug)?.measure : undefined) === 'time';
  const out: TrendMetric[] = ['load'];
  if (timed) out.push('time');
  else if (points.some((p) => p.bestReps !== null)) out.push('one_rm');
  // Trained with and without load (pull-ups): days without load only show in reps.
  if (!timed && points.some((p) => p.topLoadKg === null && p.bestReps !== null)) out.push('reps');
  if (points.some((p) => p.tonnageKg > 0)) out.push('tonnage');
  return out;
}

/** The line, oldest first. Periods without a value for `metric` have no point. */
export function exerciseTrend(
  points: readonly ExercisePoint[],
  kind: PeriodKind,
  metric: TrendMetric,
  window: { from: LocalDate; to: LocalDate },
): TrendPoint[] {
  const out = new Map<LocalDate, TrendPoint>();
  for (const p of points) {
    if (p.date < window.from || p.date > window.to) continue;
    const period = periodOf(kind, p.date);
    const value = metric === 'tonnage' ? p.tonnageKg || null : metricValue(p, metric);
    if (value === null) continue;
    const sum = metric === 'tonnage';
    const prev = out.get(period.start);
    if (!prev) {
      out.set(period.start, { period, date: period.start, value, bestOn: sum ? null : p.date, days: 1, sets: p.sets });
      continue;
    }
    prev.days += 1;
    prev.sets += p.sets;
    if (sum) prev.value = Math.round((prev.value + value) * 10) / 10;
    else if (value > prev.value || (value === prev.value && p.date > (prev.bestOn ?? ''))) {
      prev.value = value;
      prev.bestOn = p.date;
    }
  }
  return [...out.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
