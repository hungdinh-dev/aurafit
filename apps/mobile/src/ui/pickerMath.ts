/**
 * Pure maths of the scroll pickers (UI-04): wheel, ruler and rep strip. No React, no I/O, so it is
 * unit-tested on its own (`__tests__/pickerMath.test.ts`).
 */

/** Decimals of a number (0.5 → 1, 1.25 → 2), to keep `min + k × step` free of float noise. */
export function decimalsOf(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const text = String(n);
  const e = text.indexOf('e-');
  if (e >= 0) return Number(text.slice(e + 2));
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Rounds away binary float noise (0.1 + 0.2 → 0.3). */
export function clean(n: number, decimals = 6): number {
  return Number(n.toFixed(decimals));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Nearest `min + k × step`, clamped to [min, max]. */
export function snapToStep(value: number, step: number, min: number, max: number): number {
  if (!(step > 0)) return clamp(value, min, max);
  const places = Math.max(decimalsOf(step), decimalsOf(min));
  const k = Math.round((value - min) / step);
  const snapped = clean(min + k * step, places);
  // The top value may be off-grid (max not on a step): keep the last on-grid value below it.
  if (snapped > max) return clean(min + Math.floor(clean((max - min) / step)) * step, places);
  if (snapped < min) return min;
  return snapped;
}

/** Every value `min, min + step, …` up to `max` (inclusive). */
export function stepValues(min: number, max: number, step: number): number[] {
  if (!(step > 0) || max < min) return [min];
  const places = Math.max(decimalsOf(step), decimalsOf(min));
  const count = Math.floor(clean((max - min) / step)) + 1;
  return Array.from({ length: count }, (_, i) => clean(min + i * step, places));
}

/** Index of the value nearest to `value` in an ascending list (0 when the list is empty). */
export function nearestIndex(values: readonly number[], value: number): number {
  if (values.length === 0) return 0;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < values.length; i++) {
    const d = Math.abs((values[i] as number) - value);
    if (d < bestDist) {
      best = i;
      bestDist = d;
    }
  }
  return best;
}

/** Value at an index, with the index clamped into the list. */
export function valueAt(values: readonly number[], index: number): number {
  if (values.length === 0) return 0;
  return values[clamp(Math.round(index), 0, values.length - 1)] as number;
}

/** Scroll offset → index of the item under the centre line. */
export function offsetToIndex(offset: number, itemSize: number, count: number): number {
  if (count <= 0 || !(itemSize > 0)) return 0;
  return clamp(Math.round(offset / itemSize), 0, count - 1);
}

/** Index → scroll offset that puts that item under the centre line (content has centring spacers). */
export function indexToOffset(index: number, itemSize: number): number {
  return Math.max(0, index) * itemSize;
}

/** Spacer before the first and after the last item so both can reach the centre line. */
export function centerPadding(viewport: number, itemSize: number): number {
  return Math.max(0, (viewport - itemSize) / 2);
}

/** Indexes [start, end] of the items shown around `index` (`half` on each side), clamped. */
export function visibleWindow(index: number, count: number, half: number): { start: number; end: number } {
  if (count <= 0) return { start: 0, end: -1 };
  return { start: clamp(index - half, 0, count - 1), end: clamp(index + half, 0, count - 1) };
}

/** Next value in a list from `value` (+1 / −1); stays at the end. */
export function stepInList(values: readonly number[], value: number, direction: 1 | -1): number {
  return valueAt(values, nearestIndex(values, value) + direction);
}

/**
 * A wheel that goes round (23 → 00) is its list laid out several times over: an odd number of laps, with
 * at least `room` rows on each side of the middle one for a long flick.
 */
export function wheelLaps(length: number, room = 24): number {
  return length > 0 ? 2 * Math.ceil(room / length) + 1 : 1;
}

/** The same item in the middle lap. */
export function middleLap(position: number, length: number, laps: number): number {
  return length > 0 ? Math.floor(laps / 2) * length + (position % length) : 0;
}

/** Where item `index` is closest to `from` on a wheel that goes round. */
export function nearestLap(from: number, index: number, length: number, laps: number): number {
  let best = middleLap(index, length, laps);
  for (let lap = 0; lap < laps; lap++) {
    const position = lap * length + index;
    if (Math.abs(position - from) < Math.abs(best - from)) best = position;
  }
  return best;
}

/** Wheel row look by distance from the centre row (iPhone picker: 24 / 20 / 17 pt). */
export function wheelRowStyle(distance: number): { fontSize: number; opacity: number; bold: boolean } {
  const d = Math.abs(distance);
  if (d === 0) return { fontSize: 24, opacity: 1, bold: true };
  if (d === 1) return { fontSize: 20, opacity: 0.55, bold: false };
  return { fontSize: 17, opacity: 0.28, bold: false };
}

/**
 * Value of a major (labelled) tick: the smallest "round" number that is a multiple of the step and
 * at least 4 steps wide, so labels never crowd (step 2 → 10, 2.5 → 10, 5 → 20, 1.25 → 5).
 */
export function defaultMajorEvery(step: number): number {
  if (!(step > 0)) return 1;
  const candidates = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  for (const c of candidates) {
    if (c >= step * 4 - 1e-9 && isMultiple(c, step)) return c;
  }
  return clean(step * 5);
}

/** `value` is a whole multiple of `of` (float-tolerant). */
export function isMultiple(value: number, of: number): boolean {
  if (!(of > 0)) return false;
  const q = value / of;
  return Math.abs(q - Math.round(q)) < 1e-6;
}

/** Minutes of the day → hour + minute, after snapping minutes to `step` (23:58 step 5 → 23:55). */
export function splitMinutes(minutesOfDay: number, step = 5): { hour: number; minute: number } {
  const day = 24 * 60;
  const lastSlot = day - (step > 0 ? step : 1);
  const snapped = snapToStep(((Math.round(minutesOfDay) % day) + day) % day, step > 0 ? step : 1, 0, lastSlot);
  return { hour: Math.floor(snapped / 60), minute: snapped % 60 };
}

export function joinMinutes(hour: number, minute: number): number {
  return clamp(Math.round(hour), 0, 23) * 60 + clamp(Math.round(minute), 0, 59);
}

/** Seconds → minute + second columns, seconds snapped to `secondStep` (100 s step 15 → 1:45). */
export function splitSeconds(totalSec: number, secondStep = 15): { minutes: number; seconds: number } {
  const step = secondStep > 0 ? secondStep : 1;
  const snapped = Math.max(0, Math.round(totalSec / step) * step);
  return { minutes: Math.floor(snapped / 60), seconds: snapped % 60 };
}

/** Minute + second columns → seconds, clamped to [minSec, maxSec]. */
export function joinSeconds(minutes: number, seconds: number, minSec: number, maxSec: number): number {
  return clamp(Math.max(0, minutes) * 60 + Math.max(0, seconds), minSec, maxSec);
}

/** "2:30" – minutes and zero-padded seconds (locale-free digits). */
export function formatMinSec(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Zero-padded two digits ("07"). */
export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Parses a typed number: accepts "62,5" and "62.5", spaces and a trailing unit ("62,5 kg").
 * Returns null when there is no number.
 */
export function parseTyped(text: string): number | null {
  const match = /-?\d+(?:[.,]\d+)?/.exec(text.replace(/\s/g, ''));
  if (!match) return null;
  const n = Number(match[0].replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Where a rep sits against the target range: the band's ends get rounded corners. */
export function bandPosition(value: number, lo?: number, hi?: number): 'none' | 'only' | 'start' | 'end' | 'middle' {
  if (lo === undefined || hi === undefined || value < lo || value > hi) return 'none';
  if (lo === hi) return 'only';
  if (value === lo) return 'start';
  if (value === hi) return 'end';
  return 'middle';
}
