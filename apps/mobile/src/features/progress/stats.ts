/**
 * Aggregation of the Stats screen (PRG-05 FR-12, BR-3, BR-4, BR-5a, BR-8): averages over logged,
 * closed days only; unlogged days counted separately; months of the year view; deficit by weight
 * trend; macro split. Pure – inputs come from the energy rows, meals and weigh-ins.
 */
import { health, nutrition, time } from '@aurafit/core';

import { perLoggedDay } from './intake';

type LocalDate = time.LocalDate;

export interface StatsDay {
  day: LocalDate;
  logged: boolean;
  intakeKcal: number;
  /** Plan + bonus; `null` without targets. */
  targetKcal: number | null;
  deficitKcal: number | null;
}

export interface RangeSummary {
  /** Mean intake of logged, closed days (BR-3, BR-4); `null` when none. */
  avgIntakeKcal: number | null;
  /** Mean deficit of the same days that have one; `null` when none. */
  avgDeficitKcal: number | null;
  /** Logged, closed days that stayed within their target. */
  inTarget: number;
  /** Logged, closed days – the denominator of `inTarget`. */
  counted: number;
  /** Closed days since the account start with nothing logged ("Ngày chưa ghi", AC-4). */
  unlogged: number;
}

const closed = (day: LocalDate, today: LocalDate) => time.compareDates(day, today) < 0;
const started = (day: LocalDate, minDay: LocalDate | null) => minDay === null || time.compareDates(day, minDay) >= 0;
const mean = (xs: readonly number[]): number | null => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/**
 * Summary tiles of a range (FR-12). Today is provisional and never averaged (BR-4); unlogged days
 * have no deficit and stay out of every mean (BR-3), they only feed `unlogged`.
 */
export function summarizeRange(days: readonly StatsDay[], today: LocalDate, minDay: LocalDate | null = null): RangeSummary {
  const counted = days.filter((d) => d.logged && closed(d.day, today) && started(d.day, minDay));
  const deficits = counted.flatMap((d) => (d.deficitKcal === null ? [] : [d.deficitKcal]));
  const avgIntake = perLoggedDay(counted.map((d) => ({ days: 1, sum: d.intakeKcal })));
  return {
    avgIntakeKcal: avgIntake === null ? null : Math.round(avgIntake),
    avgDeficitKcal: mean(deficits),
    inTarget: counted.filter((d) => d.targetKcal !== null && Math.round(d.intakeKcal) <= d.targetKcal).length,
    counted: counted.length,
    unlogged: days.filter((d) => !d.logged && closed(d.day, today) && started(d.day, minDay)).length,
  };
}

/** `pending`: the current month has no closed day yet (e.g. on the 1st), so it is neither empty nor data. */
export type MonthStatus = 'future' | 'beforeStart' | 'pending' | 'empty' | 'data';

export interface MonthBucket {
  /** First day of the month. */
  start: LocalDate;
  /** 1–12. */
  month: number;
  status: MonthStatus;
  /** Holds today: its numbers are provisional. */
  current: boolean;
  avgIntakeKcal: number | null;
  avgDeficitKcal: number | null;
  avgTargetKcal: number | null;
  counted: number;
}

/**
 * The 12 months of a year (BR-8): each is the mean of its logged, closed days; a month without any
 * is `empty` ("chưa có dữ liệu"), a month after today `future`, one before the account `beforeStart`.
 */
export function yearBuckets(year: number, days: readonly StatsDay[], today: LocalDate, minDay: LocalDate | null = null): MonthBucket[] {
  const byMonth = new Map<number, StatsDay[]>();
  for (const d of days) {
    if (Number(d.day.slice(0, 4)) !== year) continue;
    const m = Number(d.day.slice(5, 7));
    const list = byMonth.get(m);
    if (list) list.push(d);
    else byMonth.set(m, [d]);
  }
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const start = time.makeLocalDate(year, month, 1);
    const end = time.monthRange(start).end;
    const s = summarizeRange(byMonth.get(month) ?? [], today, minDay);
    const counted = (byMonth.get(month) ?? []).filter((d) => d.logged && closed(d.day, today) && started(d.day, minDay));
    const status: MonthStatus =
      time.compareDates(start, today) > 0
        ? 'future'
        : minDay !== null && time.compareDates(end, minDay) < 0
          ? 'beforeStart'
          : s.counted > 0
            ? 'data'
            : hasClosedDay(start, end, today, minDay)
              ? 'empty'
              : 'pending';
    return {
      start,
      month,
      status,
      current: time.compareDates(start, today) <= 0 && time.compareDates(today, end) <= 0,
      avgIntakeKcal: s.avgIntakeKcal,
      avgDeficitKcal: s.avgDeficitKcal,
      avgTargetKcal: mean(counted.flatMap((d) => (d.targetKcal === null ? [] : [d.targetKcal]))),
      counted: s.counted,
    };
  });
}

/** Some day of [start, end] since the account start is already closed. */
function hasClosedDay(start: LocalDate, end: LocalDate, today: LocalDate, minDay: LocalDate | null): boolean {
  const first = minDay !== null ? time.maxDate(start, minDay) : start;
  const last = time.minDate(end, time.addDays(today, -1));
  return time.compareDates(first, last) <= 0;
}

/** Year tiles: months within target, months with data, months without data (BR-8). */
export function summarizeYear(buckets: readonly MonthBucket[]): { inTarget: number; counted: number; empty: number } {
  const data = buckets.filter((b) => b.status === 'data');
  return {
    inTarget: data.filter((b) => b.avgTargetKcal !== null && b.avgIntakeKcal !== null && b.avgIntakeKcal <= b.avgTargetKcal).length,
    counted: data.length,
    empty: buckets.filter((b) => b.status === 'empty').length,
  };
}

export interface WeightTrendDeficit {
  /** Trend change × 7 700 ÷ days (negative = deficit). */
  kcalPerDay: number;
  changeKg: number;
  days: number;
}

/** Shortest window that gives a meaningful trend-based deficit. */
export const TREND_DEFICIT_MIN_DAYS = 7;

/**
 * Deficit by weight trend over [from, to] (BR-5a, research 05 §3.4): (trend at the end − trend at
 * the start) × 7 700 kcal/kg ÷ days. The start is the trend the day before `from`, or the first
 * weigh-in inside the range. `null` with fewer than two weigh-ins or under 7 days.
 */
export function weightTrendDeficit(weighIns: readonly health.WeighIn[], from: LocalDate, to: LocalDate): WeightTrendDeficit | null {
  const inRange = health.dailyWeights(weighIns).filter((w) => time.compareDates(w.date, to) <= 0);
  if (inRange.length < 2) return null;
  const points = health.weightTrend(inRange, { until: to });
  const before = time.addDays(from, -1);
  const lead = health.trendOn(points, before);
  const first = points.find((p) => p.weightKg !== null && time.compareDates(p.date, from) >= 0);
  const startDate = lead !== null ? before : first?.date;
  const startKg = lead ?? first?.trendKg;
  const endKg = health.trendOn(points, to);
  if (startDate === undefined || startKg === undefined || endKg === null) return null;
  const days = time.diffDays(startDate, to);
  const weighedInside = inRange.filter((w) => time.compareDates(w.date, from) >= 0).length;
  if (days < TREND_DEFICIT_MIN_DAYS || weighedInside < 1) return null;
  const changeKg = Math.round((endKg - startKg) * 100) / 100;
  return { kcalPerDay: Math.round(((endKg - startKg) * nutrition.KCAL_PER_KG) / days), changeKg, days };
}

export interface MacroSplit {
  /** Shares of energy from carbs, protein, fat (0–1, sum 1); `null` without any. */
  actual: { carb: number; protein: number; fat: number } | null;
  target: { carb: number; protein: number; fat: number } | null;
}

const shares = (carbG: number, proteinG: number, fatG: number) => {
  const carb = carbG * 4;
  const protein = proteinG * 4;
  const fat = fatG * 9;
  const total = carb + protein + fat;
  return total > 0 ? { carb: carb / total, protein: protein / total, fat: fat / total } : null;
};

/** Energy shares of the macros eaten vs the target's (FR-12, 4/4/9 kcal per g). */
export function macroSplit(
  eaten: { carb_g: number; protein_g: number; fat_g: number },
  target: { carb_g: number | null; protein_g: number | null; fat_g: number | null } | null,
): MacroSplit {
  return {
    actual: shares(eaten.carb_g, eaten.protein_g, eaten.fat_g),
    target:
      target && target.carb_g !== null && target.protein_g !== null && target.fat_g !== null
        ? shares(target.carb_g, target.protein_g, target.fat_g)
        : null,
  };
}

/** Whole percentages of a split that add up to 100 (largest remainder). */
export function percentages(split: { carb: number; protein: number; fat: number }): { carb: number; protein: number; fat: number } {
  const keys = ['carb', 'protein', 'fat'] as const;
  const raw = keys.map((k) => split[k] * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, r: v - floors[i]! })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i]! += 1;
    left -= 1;
  }
  return { carb: floors[0]!, protein: floors[1]!, fat: floors[2]! };
}
