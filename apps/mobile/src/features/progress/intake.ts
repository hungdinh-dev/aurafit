/**
 * What was eaten, per period: the one source of kcal and macros for every chart and statistic of the
 * progress pages (PRG-02). Rows come from the `intake_series` RPC (`useIntakeSeries` in ./api): sums
 * and the number of days with food, and no row for a period without food. Not logged is a gap here,
 * never 0. Pure.
 */
import { nutrition, time } from '@aurafit/core';

import type { DayEnergyRow } from '@/features/energy/energyRows';

import type { TabRange } from './chart';

type LocalDate = time.LocalDate;

export type IntakeBucket = 'day' | 'week' | 'month' | 'year';
export type IntakeField = 'kcal' | 'protein_g' | 'carb_g' | 'fat_g';

/** A period with food: the sums, and the number of days they were eaten on. */
export type IntakePeriod = { start: LocalDate; days: number } & Record<IntakeField, number>;

/**
 * Sum ÷ days with food over any list of periods; `null` without food. Weighted by day, so a month is
 * the same number from its days, its weeks or its own row.
 */
export function perLoggedDay(periods: readonly { days: number; sum: number }[]): number | null {
  const days = periods.reduce((n, p) => n + p.days, 0);
  return days > 0 ? periods.reduce((n, p) => n + p.sum, 0) / days : null;
}

export function averageIntake(rows: readonly IntakePeriod[], field: IntakeField): number | null {
  return perLoggedDay(rows.map((r) => ({ days: r.days, sum: r[field] })));
}

/** Grams eaten over all rows (macro split); `null` without food. */
export function macroTotals(rows: readonly IntakePeriod[]): { carb_g: number; protein_g: number; fat_g: number } | null {
  if (!rows.some((r) => r.days > 0)) return null;
  const sum = (field: IntakeField) => rows.reduce((n, r) => n + r[field], 0);
  return { carb_g: sum('carb_g'), protein_g: sum('protein_g'), fat_g: sum('fat_g') };
}

/** First day of the period that holds `day` (weeks start on Monday, like the RPC). */
export function periodStart(bucket: IntakeBucket, day: LocalDate): LocalDate {
  switch (bucket) {
    case 'day':
      return day;
    case 'week':
      return time.startOfWeek(day);
    case 'month':
      return time.monthRange(day).start;
    case 'year':
      return time.makeLocalDate(Number(day.slice(0, 4)), 1, 1);
  }
}

const PERIODS: Readonly<Record<IntakeBucket, number>> = { day: 14, week: 8, month: 12, year: 5 };

export interface IntakeWindow {
  bucket: IntakeBucket;
  from: LocalDate;
  to: LocalDate;
  /** First day of every period, oldest first. */
  starts: LocalDate[];
}

/**
 * What a range of the Tiến độ tab reads. The daily ranges include today (shown as provisional);
 * weeks, months and years hold closed days only. Nothing before `minDay`, the account start (PRG-05
 * BR-7): with both rules a period has the same average here and on the Stats page.
 */
export function intakeWindow(range: TabRange, today: LocalDate, minDay: LocalDate | null = null): IntakeWindow {
  const daily = range === 'thisWeek' || range === 'day';
  const bucket = range === 'thisWeek' ? 'day' : range;
  const to = daily ? today : time.addDays(today, -1);
  let starts = [periodStart(bucket, to)];
  if (range === 'thisWeek') starts = time.weekDates(today);
  else while (starts.length < PERIODS[bucket]) starts.unshift(periodStart(bucket, time.addDays(starts[0]!, -1)));
  return { bucket, from: minDay === null ? starts[0]! : time.maxDate(starts[0]!, minDay), to, starts };
}

export interface IntakePoint {
  key: LocalDate;
  /** Eaten per day with food; `null` = nothing logged. */
  value: number | null;
  /** Today: still being eaten, never averaged (PRG-05 BR-4). */
  live: boolean;
}

/** Bars and average of one nutrient over a range. Weeks, months and years start at the first one with food. */
export function intakePoints(
  rows: readonly IntakePeriod[],
  field: IntakeField,
  window: IntakeWindow,
  today: LocalDate
): { points: IntakePoint[]; avg: number | null } {
  const daily = window.bucket === 'day';
  const byStart = new Map(rows.map((r) => [r.start, r]));
  const first = daily ? 0 : window.starts.findIndex((s) => byStart.has(s));
  const starts = first < 0 ? [] : window.starts.slice(first);
  return {
    points: starts.map((key) => {
      const row = byStart.get(key);
      return { key, value: row ? averageIntake([row], field) : null, live: daily && key === today };
    }),
    avg: averageIntake(daily ? rows.filter((r) => r.start !== today) : rows, field),
  };
}

/** The energy row of a day with its food taken from `intake_series`, so tiles and bars share one source. */
export function withIntake(row: DayEnergyRow, food: IntakePeriod | undefined): DayEnergyRow {
  const logged = food !== undefined && food.days > 0;
  // Not rounded: an average of rounded days would drift from the average of the series.
  const intakeKcal = logged ? food.kcal : 0;
  const { tdeeKcal, planTargetKcal } = row;
  return {
    ...row,
    logged,
    intakeKcal,
    energy:
      tdeeKcal !== null && planTargetKcal !== null
        ? nutrition.dayEnergy({ tdeeKcal, planTargetKcal, bonusKcal: row.bonus.bonusKcal, intakeKcal, logged })
        : null,
  };
}
