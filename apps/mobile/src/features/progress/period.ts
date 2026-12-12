/**
 * Periods of the Stats screen (PRG-05 FR-10, FR-11, BR-7): Ngày / Tuần / Tháng / Năm around an anchor
 * day, or a custom range from the date picker; previous / next period; route params. Pure.
 */
import { time } from '@aurafit/core';

type LocalDate = time.LocalDate;

export const STATS_MODES = ['day', 'week', 'month', 'year'] as const;
export type StatsMode = (typeof STATS_MODES)[number] | 'custom';

export interface StatsPeriod {
  mode: StatsMode;
  from: LocalDate;
  to: LocalDate;
}

const yearOf = (day: LocalDate): number => Number(day.slice(0, 4));

/** The period of `mode` that holds `anchor` (Monday weeks, calendar months and years). */
export function periodFor(mode: Exclude<StatsMode, 'custom'>, anchor: LocalDate): StatsPeriod {
  if (mode === 'day') return { mode, from: anchor, to: anchor };
  if (mode === 'week') {
    const { start, end } = time.weekRange(anchor);
    return { mode, from: start, to: end };
  }
  if (mode === 'month') {
    const { start, end } = time.monthRange(anchor);
    return { mode, from: start, to: end };
  }
  const y = yearOf(anchor);
  return { mode, from: time.makeLocalDate(y, 1, 1), to: time.makeLocalDate(y, 12, 31) };
}

/** The period before (`-1`) or after (`1`); a custom range moves by its own length. */
export function shiftPeriod(period: StatsPeriod, dir: -1 | 1): StatsPeriod {
  if (period.mode === 'custom') {
    const len = time.diffDays(period.from, period.to) + 1;
    return { mode: 'custom', from: time.addDays(period.from, dir * len), to: time.addDays(period.to, dir * len) };
  }
  if (period.mode === 'year') return periodFor('year', time.makeLocalDate(yearOf(period.from) + dir, 1, 1));
  return periodFor(period.mode, dir === 1 ? time.addDays(period.to, 1) : time.addDays(period.from, -1));
}

/** Arrows (FR-11): no period that starts after today, none that ends before the account (BR-7). */
export function canShiftPeriod(period: StatsPeriod, dir: -1 | 1, today: LocalDate, minDay: LocalDate | null = null): boolean {
  if (dir === 1) return time.compareDates(period.to, today) < 0;
  return minDay === null || time.compareDates(period.from, minDay) > 0;
}

/** Days of the period that can hold data: not after today. */
export function dataRange(period: StatsPeriod, today: LocalDate): { from: LocalDate; to: LocalDate } {
  const to = time.minDate(period.to, today);
  return { from: time.minDate(period.from, to), to };
}

/**
 * The period for a range picked in the date picker (FR-10): this month so far ⇒ Tháng, a whole
 * Monday–Sunday week or the current week so far ⇒ Tuần, anything else ⇒ a custom range.
 */
export function periodForRange(from: LocalDate, to: LocalDate, today: LocalDate): StatsPeriod {
  if (from === to) return { mode: 'day', from, to };
  const month = time.monthRange(from);
  if (from === month.start && (to === month.end || (to === today && time.compareDates(today, month.end) <= 0))) {
    return { mode: 'month', from: month.start, to: month.end };
  }
  const week = time.weekRange(from);
  if (from === week.start && (to === week.end || (to === today && time.compareDates(today, week.end) <= 0))) {
    return { mode: 'week', from: week.start, to: week.end };
  }
  return { mode: 'custom', from, to };
}

/** Route params of `/progress/stats` (strings only). */
export type StatsParams = { mode?: string; from?: string; to?: string };

export function toStatsParams(period: StatsPeriod): { mode: StatsMode; from: LocalDate; to: LocalDate } {
  return { mode: period.mode, from: period.from, to: period.to };
}

/** Parses the route params; anything missing or invalid opens the current week (FR-14). */
export function fromStatsParams(params: StatsParams, today: LocalDate): StatsPeriod {
  const valid = (v: string | undefined): v is LocalDate => typeof v === 'string' && time.isValidLocalDate(v);
  const mode = params.mode;
  const from = valid(params.from) ? params.from : null;
  if (mode === 'custom' && from && valid(params.to) && time.compareDates(from, params.to) <= 0) {
    return { mode: 'custom', from, to: params.to };
  }
  if (mode === 'day' || mode === 'week' || mode === 'month' || mode === 'year') {
    return periodFor(mode, from ?? today);
  }
  return periodFor('week', today);
}
