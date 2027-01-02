import { addDays, diffDays, type LocalDate } from './dates';

/**
 * WRK-48 – public holidays of Vietnam with their official days off, substitute days included.
 *
 * Typed in once a year from the official notice, never computed: the lunar calendar built into
 * JavaScript (`Intl`, ICU 77) puts Tết 2027 on 7 February, one day late, and no formula knows the
 * substitute days. The notice of the next year comes out around October.
 *
 * 2027: Tết and National Day from Thông báo 11483/TB-BNV (9 October 2026); 24 November from
 * Nghị quyết 28/2026/QH16; Hùng Kings' day and 30/4 – 3/5 (Monday replaces Saturday 1/5) from the press.
 */
export type HolidayCode = 'new_year' | 'tet' | 'hung_kings' | 'victory_labour' | 'national' | 'culture';

export interface Holiday {
  code: HolidayCode;
  /** First and last day off, inclusive. */
  from: LocalDate;
  to: LocalDate;
}

export const HOLIDAYS: readonly Holiday[] = [
  { code: 'new_year', from: '2027-01-01', to: '2027-01-01' },
  { code: 'tet', from: '2027-02-04', to: '2027-02-10' },
  { code: 'hung_kings', from: '2027-04-16', to: '2027-04-16' },
  { code: 'victory_labour', from: '2027-04-30', to: '2027-05-03' },
  { code: 'national', from: '2027-09-02', to: '2027-09-03' },
  { code: 'culture', from: '2027-11-24', to: '2027-11-24' },
];

/** The holiday `date` belongs to. */
export function holidayOn(date: LocalDate): Holiday | null {
  return HOLIDAYS.find((h) => date >= h.from && date <= h.to) ?? null;
}

/** Holidays with at least one day in `from` … `to`. */
export function holidaysIn(from: LocalDate, to: LocalDate): Holiday[] {
  return HOLIDAYS.filter((h) => h.from <= to && h.to >= from);
}

/** The holiday that starts the day after `today`. */
export function holidayTomorrow(today: LocalDate): Holiday | null {
  const tomorrow = addDays(today, 1);
  return HOLIDAYS.find((h) => h.from === tomorrow) ?? null;
}

/** Number of days off. */
export function holidayLength(h: Holiday): number {
  return diffDays(h.from, h.to) + 1;
}
