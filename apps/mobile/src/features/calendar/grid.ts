/**
 * Shared calendar (NOT-03, board LC1), the hour grid: which dates a 1 / 3 / 7-day or month view shows,
 * the hours it spans, where a block sits and which hour is on top when it opens. Pure, tested in
 * `__tests__/grid.test.ts`.
 */
import { time, workout } from '@aurafit/core';

export type TimeSpan = 1 | 3 | 7 | 'month';
export const TIME_SPANS: readonly TimeSpan[] = [1, 3, 7, 'month'];
export const DEFAULT_SPAN: TimeSpan = 3;

/** Hours shown when no block lies outside them. */
export const DEFAULT_FROM_HOUR = 6;
export const DEFAULT_TO_HOUR = 22;
/** Shortest block drawn, so a short session still shows its name. */
export const MIN_BLOCK_MIN = 30;
const DAY_MIN = time.MINUTES_PER_DAY;

/** The span saved on this device; anything unknown is the default. */
export function parseSpan(saved: string | null): TimeSpan {
  return TIME_SPANS.find((s) => String(s) === saved) ?? DEFAULT_SPAN;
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

/** `date` belongs to the view; the days around a month do not. */
export function isInView(date: string, anchor: string, span: TimeSpan): boolean {
  return span === 'month' ? date.slice(0, 7) === anchor.slice(0, 7) : viewDates(anchor, span).includes(date);
}

/** Another number of days: today stays on screen when it was there, instead of the first day of the week or month. */
export function anchorForSpan(anchor: string, span: TimeSpan, today: string): string {
  return isInView(today, anchor, span) ? today : viewStart(anchor, span);
}

/** The past is loaded in steps of this many days: moving through nearby days never waits. */
const LOAD_STEP_DAYS = 60;

/** First day to load for a view: at least one step back from today (it also tells the usual training time). */
export function loadFrom(dates: readonly string[], today: string): string {
  const back = time.diffDays(dates[0] ?? today, today);
  return time.addDays(today, -LOAD_STEP_DAYS * Math.max(1, Math.ceil(back / LOAD_STEP_DAYS)));
}

export interface TimedBlock {
  startMin: number;
  minutes: number;
}

/** A block and its column inside the day when blocks overlap: `lane` of `lanes`. */
export type Laned<T> = T & { lane: number; lanes: number };

/** Where a block is drawn: at least half an hour high, and never past midnight. */
function drawnRange(b: TimedBlock): { start: number; end: number } {
  const start = Math.min(b.startMin, DAY_MIN - MIN_BLOCK_MIN);
  return { start, end: Math.min(DAY_MIN, start + Math.max(b.minutes, MIN_BLOCK_MIN)) };
}

/** The blocks of one date in order of time; those that overlap stand side by side. */
export function withLanes<T extends TimedBlock>(blocks: readonly T[]): Laned<T>[] {
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin || b.minutes - a.minutes);
  const out: Laned<T>[] = [];
  let group: T[] = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const placed = group.map((b) => {
      const { start, end } = drawnRange(b);
      const free = laneEnds.findIndex((laneEnd) => laneEnd <= start);
      const lane = free >= 0 ? free : laneEnds.length;
      laneEnds[lane] = end;
      return { ...b, lane };
    });
    out.push(...placed.map((b) => ({ ...b, lanes: laneEnds.length })));
    group = [];
  };
  for (const b of sorted) {
    const { start, end } = drawnRange(b);
    if (group.length > 0 && start >= groupEnd) flush();
    if (group.length === 0) groupEnd = -1;
    group.push(b);
    groupEnd = Math.max(groupEnd, end);
  }
  if (group.length > 0) flush();
  return out;
}

/** Hours the grid spans: 06:00–22:00, widened to the whole hours that hold every block. */
export function gridHours(blocks: readonly TimedBlock[]): { from: number; to: number } {
  let from = DEFAULT_FROM_HOUR;
  let to = DEFAULT_TO_HOUR;
  for (const b of blocks) {
    const { start, end } = drawnRange(b);
    from = Math.min(from, Math.floor(start / 60));
    to = Math.max(to, Math.ceil(end / 60));
  }
  return { from, to };
}

/** Top and height (px) of a block in a grid that starts at `fromHour`. */
export function blockFrame(block: TimedBlock, fromHour: number, hourPx: number): { top: number; height: number } {
  const { start, end } = drawnRange(block);
  return { top: Math.round(((start - fromHour * 60) / 60) * hourPx), height: Math.round(((end - start) / 60) * hourPx) };
}

/** Now and the next block are both shown when they are this close. */
const NOW_AND_NEXT_MIN = 6 * 60;
/** Hour on top of days that have nothing on them. */
const EMPTY_DAY_MIN = 8 * 60;

/**
 * Minute of the day on top when the grid opens (our own rule). With today on screen: an hour before now,
 * or before what comes next today when that is far off. Other days: half an hour before the first block.
 */
export function openAtMinute(
  blocks: readonly (TimedBlock & { date: string })[],
  now: { today: string; nowMin: number; isVisible: boolean }
): number {
  if (now.isVisible) {
    const ahead = blocks.filter((b) => b.date === now.today && drawnRange(b).end > now.nowMin).map((b) => b.startMin);
    const next = ahead.length > 0 ? Math.min(...ahead) : now.nowMin;
    return Math.max(0, (next - now.nowMin <= NOW_AND_NEXT_MIN ? Math.min(next, now.nowMin) : next) - 60);
  }
  if (blocks.length === 0) return EMPTY_DAY_MIN;
  return Math.max(0, Math.min(...blocks.map((b) => b.startMin)) - 30);
}

/** "GMT+7" / "GMT-3:30" from an offset in minutes. */
export function gmtLabel(offsetMin: number): string {
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `GMT${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}
