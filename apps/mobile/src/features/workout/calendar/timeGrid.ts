/**
 * Lịch giờ (WRK-34, screen L1e): pure helpers of the hour grid – which dates a 1 / 3 / 7-day or
 * month view shows, the hours it spans and where a session block sits. Tested in `__tests__/timeGrid.test.ts`.
 */
import { time, workout } from '@aurafit/core';

export type TimeSpan = 1 | 3 | 7 | 'month';
export const TIME_SPANS: readonly TimeSpan[] = [1, 3, 7, 'month'];

/** Hours shown when no session lies outside them. */
export const DEFAULT_FROM_HOUR = 6;
export const DEFAULT_TO_HOUR = 22;
/** Shortest block drawn, so a short session still shows its name. */
export const MIN_BLOCK_MIN = 30;

/** 'HH:MM' / 'HH:MM:SS' → minutes after midnight; null when empty or invalid. */
export function clockToMin(value: string | null | undefined): number | null {
  if (!value) return null;
  try {
    return time.parseTimeOfDay(value);
  } catch {
    return null;
  }
}

/** Minutes after midnight → Postgres `time` ('HH:MM:00'). */
export function minToClock(minutes: number): string {
  return `${time.formatTimeOfDay(minutes)}:00`;
}

/** First date of a view: the 1st of the month, the week's Monday for 7 days, else the anchor itself. */
export function viewStart(anchor: string, span: TimeSpan): string {
  if (span === 'month') return workout.addMonths(anchor, 0);
  return span === 7 ? time.startOfWeek(anchor) : anchor;
}

/** Dates of a view; a month is whole weeks (it includes a few days of the months around it). */
export function viewDates(anchor: string, span: TimeSpan): string[] {
  if (span === 'month') return workout.monthGrid(anchor);
  const from = viewStart(anchor, span);
  return Array.from({ length: span }, (_, i) => time.addDays(from, i));
}

/** Anchor after moving one view back (-1) or forward (+1). */
export function shiftAnchor(anchor: string, span: TimeSpan, direction: -1 | 1): string {
  if (span === 'month') return workout.addMonths(anchor, direction);
  return time.addDays(viewStart(anchor, span), direction * span);
}

export interface TimedBlock {
  startMin: number;
  minutes: number;
}

/**
 * Hours the grid spans: 06:00–22:00, widened to the whole hours that hold every block (a block
 * past midnight is cut at 24:00).
 */
export function gridHours(blocks: readonly TimedBlock[]): { from: number; to: number } {
  let from = DEFAULT_FROM_HOUR;
  let to = DEFAULT_TO_HOUR;
  for (const b of blocks) {
    from = Math.min(from, Math.floor(b.startMin / 60));
    to = Math.max(to, Math.min(24, Math.ceil((b.startMin + Math.max(b.minutes, MIN_BLOCK_MIN)) / 60)));
  }
  return { from, to };
}

/** Top and height (px) of a block in a grid that starts at `fromHour`. */
export function blockFrame(block: TimedBlock, fromHour: number, hourPx: number): { top: number; height: number } {
  const top = ((block.startMin - fromHour * 60) / 60) * hourPx;
  const end = Math.min(24 * 60, block.startMin + Math.max(block.minutes, MIN_BLOCK_MIN));
  return { top: Math.round(top), height: Math.max(1, Math.round(((end - block.startMin) / 60) * hourPx)) };
}

/** "GMT+7" / "GMT-3:30" from an offset in minutes. */
export function gmtLabel(offsetMin: number): string {
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `GMT${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}
