/**
 * Day navigation of Today v2 (PRG-05 FR-1 → FR-4, FR-9, BR-7): the 7-day strip, the title of the
 * selected day, week arrows, the date picker's quick filters and month grid. Pure – no React, no I/O.
 */
import { time } from '@aurafit/core';

type LocalDate = time.LocalDate;

export type DateRange = { from: LocalDate; to: LocalDate };

/** Which title the selected day gets (FR-3): Hôm nay · Hôm qua · Hôm kia · the weekday name. */
export type DayTitleKind = 'today' | 'yesterday' | 'dayBefore' | 'weekday';

export function dayTitleKind(day: LocalDate, today: LocalDate): DayTitleKind {
  const back = time.diffDays(day, today);
  if (back === 0) return 'today';
  if (back === 1) return 'yesterday';
  if (back === 2) return 'dayBefore';
  return 'weekday';
}

/** Day of the month of a "YYYY-MM-DD" date. */
export const dayOfMonth = (day: LocalDate): number => Number(day.slice(8, 10));

/** True when `day` cannot be opened: after today, or before the account existed (BR-7). */
export function isOutOfRange(day: LocalDate, today: LocalDate, minDay: LocalDate | null): boolean {
  if (time.compareDates(day, today) > 0) return true;
  return minDay !== null && time.compareDates(day, minDay) < 0;
}

/**
 * The selected day after a restart or a new calendar day: a day picked on an earlier date falls back
 * to today ("quay về hôm nay khi mở app ngày mới"), as do future days and days before the account.
 */
export function resolveSelectedDay(input: {
  picked: LocalDate | null;
  pickedOn: LocalDate | null;
  today: LocalDate;
  minDay?: LocalDate | null;
}): LocalDate {
  const { picked, pickedOn, today } = input;
  if (!picked || pickedOn !== today) return today;
  return isOutOfRange(picked, today, input.minDay ?? null) ? today : picked;
}

export interface StripDay {
  date: LocalDate;
  weekday: time.IsoWeekday;
  dayOfMonth: number;
  isToday: boolean;
  isSelected: boolean;
  /** After today: dimmed, not pressable, read as "chưa tới" (AC-7). */
  isFuture: boolean;
  /** Before the account was created (BR-7): dimmed, not pressable. */
  isBeforeStart: boolean;
}

/** The Monday → Sunday strip of the week that holds the selected day (FR-1). */
export function weekStrip(selected: LocalDate, today: LocalDate, minDay: LocalDate | null = null): StripDay[] {
  return time.weekDates(selected).map((date) => ({
    date,
    weekday: time.isoWeekday(date),
    dayOfMonth: dayOfMonth(date),
    isToday: date === today,
    isSelected: date === selected,
    isFuture: time.compareDates(date, today) > 0,
    isBeforeStart: minDay !== null && time.compareDates(date, minDay) < 0,
  }));
}

/**
 * Whether the week arrows can move (FR-2): never past the current week, never to a week that ends
 * before the account was created.
 */
export function canShiftWeek(selected: LocalDate, dir: -1 | 1, today: LocalDate, minDay: LocalDate | null = null): boolean {
  const start = time.startOfWeek(selected);
  if (dir === 1) return time.compareDates(start, time.startOfWeek(today)) < 0;
  return minDay === null || time.compareDates(time.addDays(start, -1), minDay) >= 0;
}

/**
 * The day selected after a week arrow / swipe: the same weekday one week back or ahead, kept within
 * today and the account start. Returns `selected` when the move is not allowed.
 */
export function shiftWeek(selected: LocalDate, dir: -1 | 1, today: LocalDate, minDay: LocalDate | null = null): LocalDate {
  if (!canShiftWeek(selected, dir, today, minDay)) return selected;
  const target = time.addDays(selected, 7 * dir);
  if (time.compareDates(target, today) > 0) return today;
  if (minDay !== null && time.compareDates(target, minDay) < 0) return minDay;
  return target;
}

/** Quick filters of the date picker (FR-9). `custom` is whatever the calendar holds. */
export const QUICK_FILTERS = ['today', 'yesterday', 'dayBefore', 'last7', 'last30', 'thisMonth', 'custom'] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];

/** Keeps a range inside [account start, today]; `from` never after `to`. */
export function clampRange(range: DateRange, today: LocalDate, minDay: LocalDate | null = null): DateRange {
  let to = time.minDate(range.to, today);
  let from = time.minDate(range.from, to);
  if (minDay !== null) {
    from = time.maxDate(from, minDay);
    to = time.maxDate(to, from);
  }
  return { from, to };
}

/** Range of a quick filter, e.g. "7 ngày qua" on 12/12 ⇒ 6/12 – 12/12 (AC-6). */
export function quickRange(kind: Exclude<QuickFilter, 'custom'>, today: LocalDate, minDay: LocalDate | null = null): DateRange {
  const day = (back: number) => time.addDays(today, -back);
  const raw: DateRange =
    kind === 'today'
      ? { from: today, to: today }
      : kind === 'yesterday'
        ? { from: day(1), to: day(1) }
        : kind === 'dayBefore'
          ? { from: day(2), to: day(2) }
          : kind === 'last7'
            ? { from: day(6), to: today }
            : kind === 'last30'
              ? { from: day(29), to: today }
              : { from: time.monthRange(today).start, to: today };
  return clampRange(raw, today, minDay);
}

/** The quick filter a range matches (to highlight its chip), `custom` when none does. */
export function matchQuickFilter(range: DateRange, today: LocalDate, minDay: LocalDate | null = null): QuickFilter {
  for (const kind of QUICK_FILTERS) {
    if (kind === 'custom') break;
    const r = quickRange(kind, today, minDay);
    if (r.from === range.from && r.to === range.to) return kind;
  }
  return 'custom';
}

export const isSingleDay = (range: DateRange): boolean => range.from === range.to;

/**
 * Calendar tap (FR-9): with one day picked as a custom selection, a later day closes the range;
 * any other tap starts a new single day.
 */
export function rangeAfterTap(current: DateRange, filter: QuickFilter, tapped: LocalDate): DateRange {
  if (filter === 'custom' && isSingleDay(current) && time.compareDates(tapped, current.from) > 0) {
    return { from: current.from, to: tapped };
  }
  return { from: tapped, to: tapped };
}

/** Monday-first month grid of the month holding `anchor`: `null` cells pad the first and last week. */
export function monthGrid(anchor: LocalDate): (LocalDate | null)[] {
  const { start, end } = time.monthRange(anchor);
  const cells: (LocalDate | null)[] = Array.from({ length: time.isoWeekday(start) - 1 }, () => null);
  cells.push(...time.datesBetween(start, end));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** First day of the month before / after the month holding `anchor`. */
export function shiftMonth(anchor: LocalDate, dir: -1 | 1): LocalDate {
  const { start, end } = time.monthRange(anchor);
  return dir === 1 ? time.addDays(end, 1) : time.monthRange(time.addDays(start, -1)).start;
}

/** Month arrows of the calendar: not past the current month, not before the account's month. */
export function canShiftMonth(anchor: LocalDate, dir: -1 | 1, today: LocalDate, minDay: LocalDate | null = null): boolean {
  const { start, end } = time.monthRange(anchor);
  if (dir === 1) return time.compareDates(end, today) < 0;
  return minDay === null || time.compareDates(start, minDay) > 0;
}
