/** Geometry of the exercise trend chart (WRK-43): round gridlines, true-to-date x, labels that fit. */
import { time } from '@aurafit/core';

/** 3–5 round gridlines (steps 1, 2 or 5 × 10ⁿ) that enclose every value. */
export function gridTicks(values: readonly number[], minStep = 1): number[] {
  if (values.length === 0) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const raw = Math.max(minStep, (hi - lo) / 3);
  const pow = 10 ** Math.floor(Math.log10(raw) + 1e-9);
  const step = Math.max(minStep, ([1, 2, 5, 10].find((m) => m * pow >= raw - 1e-9) ?? 10) * pow);
  let from = Math.floor(lo / step + 1e-9);
  let to = Math.ceil(hi / step - 1e-9);
  // A flat line sits in the middle instead of on the frame.
  if (to === from) {
    from = Math.max(0, from - 1);
    to += 1;
  }
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toFixed(4)));
}

/** x of each date between `left` and `right`, spaced by real days (one date alone sits in the middle). */
export function dateXs(dates: readonly string[], left: number, right: number): number[] {
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return [];
  const span = time.diffDays(first, last);
  if (span <= 0) return dates.map(() => (left + right) / 2);
  return dates.map((d) => left + (time.diffDays(first, d) / span) * (right - left));
}

/** Index of the point closest to `x` (−1 without points). */
export function nearestIndex(xs: readonly number[], x: number): number {
  let best = -1;
  xs.forEach((v, i) => {
    if (best < 0 || Math.abs(v - x) < Math.abs(xs[best]! - x)) best = i;
  });
  return best;
}

/** Points that get a date label: the last, the first, then up to `max` in all at least `gap` px apart. */
export function labelIndexes(xs: readonly number[], gap: number, max = 4): number[] {
  if (xs.length === 0) return [];
  const last = xs.length - 1;
  const picked = [last];
  const fits = (i: number) => picked.every((p) => Math.abs(xs[p]! - xs[i]!) >= gap);
  if (fits(0)) picked.push(0);
  const step = (xs[last]! - xs[0]!) / (max - 1);
  for (let k = 1; k < max - 1; k += 1) {
    const i = nearestIndex(xs, xs[0]! + k * step);
    if (fits(i)) picked.push(i);
  }
  return picked.sort((a, b) => a - b);
}
