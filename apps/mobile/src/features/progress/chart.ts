/**
 * Chart shaping for the Progress screen (PRG-02 / PRG-03 / PRG-04): bars, score heatmap and the
 * weekly review. Pure functions – values come from ./intake, server summaries and daily_scores.
 */
import { coach, time } from '@aurafit/core';

export type Metric = 'kcal' | 'protein' | 'water' | 'sleep' | 'weight';
export type Range = 'day' | 'week' | 'month' | 'year';
/** Ranges of the Tiến độ tab: this Monday–Sunday week, then the bars of each `Range`. */
export type TabRange = 'thisWeek' | Range;
export const TAB_RANGES: readonly TabRange[] = ['thisWeek', 'day', 'week', 'month', 'year'];

export interface BarInput {
  key: string;
  label: string;
  value: number | null;
  /** Still being filled (today): drawn faded, left out of the average. */
  live?: boolean;
}

export interface Bar extends BarInput {
  /** 0–1 height relative to the chart max. */
  ratio: number;
  /** More than 10 % over the target (drawn orange). */
  over: boolean;
}

export interface BarChart {
  bars: Bar[];
  avg: number | null;
  max: number;
  /** Target line as a 0–1 ratio, when a target exists. */
  targetRatio: number | null;
}

export const OVER_TARGET = 1.1;

export function buildBars(input: readonly BarInput[], target: number | null = null): BarChart {
  const filled = input.filter((b): b is BarInput & { value: number } => b.value !== null && b.value > 0);
  const max = Math.max(1, ...filled.map((b) => b.value), target ?? 0) * 1.1;
  const values = filled.filter((b) => !b.live).map((b) => b.value);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return {
    bars: input.map((b) => ({
      ...b,
      ratio: b.value && b.value > 0 ? b.value / max : 0,
      over: target !== null && b.value !== null && b.value > target * OVER_TARGET,
    })),
    avg,
    max,
    targetRatio: target ? target / max : null,
  };
}

/**
 * Monday → Sunday of the week of `today`, taken from the last 14 daily points: days without a point
 * (still to come, not closed yet) stay empty.
 */
export function thisWeekPoints<P extends { key: string; value: number | null }>(points: readonly P[], today: string): { key: string; value: number | null }[] {
  const byDate = new Map(points.map((p) => [p.key, p.value]));
  return time.weekDates(today).map((d) => ({ key: d, value: d > today ? null : (byDate.get(d) ?? null) }));
}

/** Bars with a value above 0 (days / weeks that were logged). */
export function loggedCount(points: readonly { value: number | null }[]): number {
  return points.filter((p) => p.value !== null && p.value > 0).length;
}

export interface HeatCell {
  date: string;
  /** null = no score (future / not closed / not enough data). */
  score: number | null;
  /** 0–4 colour step. */
  level: number;
  /** Closed without food logged: neither good nor bad, and not in any average. */
  incomplete: boolean;
}

/** Score → 0–4 step (0 = none/low). */
export function heatLevel(score: number | null): number {
  if (score === null) return 0;
  if (score >= 90) return 4;
  if (score >= 75) return 3;
  if (score >= 60) return 2;
  if (score > 0) return 1;
  return 0;
}

/** `weeks` columns (Monday-first) ending with the week of `today`. */
export function heatmapWeeks(rows: readonly ScoreRow[], today: string, weeks = 18): HeatCell[][] {
  const byDate = new Map(rows.map((r) => [r.localDate, r]));
  const start = time.addDays(time.startOfWeek(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = time.addDays(start, w * 7 + d);
      const row = date > today ? undefined : byDate.get(date);
      const incomplete = row?.result === 'incomplete';
      const score = row && !incomplete ? row.total : null;
      return { date, score, level: heatLevel(score), incomplete };
    })
  );
}

export interface ScoreRow {
  localDate: string;
  total: number;
  result: coach.DayResult;
}

export interface WeeklyReview {
  avg: number;
  passed: number;
  /** Days with a score. */
  days: number;
  best: ScoreRow;
  /** Closed days without enough data: in none of the numbers above. */
  incomplete: number;
}

/** Summary of the scored days in [weekStart, weekStart + 6]. */
export function weeklyReview(rows: readonly ScoreRow[], weekStart: string): WeeklyReview | null {
  const end = time.addDays(weekStart, 6);
  const closed = rows.filter((r) => r.localDate >= weekStart && r.localDate <= end);
  const week = closed.filter((r) => r.result !== 'incomplete');
  if (week.length === 0) return null;
  const best = week.reduce((a, b) => (b.total > a.total ? b : a));
  return {
    avg: Math.round(week.reduce((s, r) => s + r.total, 0) / week.length),
    passed: week.filter((r) => coach.isPassing(r.result)).length,
    days: week.length,
    best,
    incomplete: closed.length - week.length,
  };
}
