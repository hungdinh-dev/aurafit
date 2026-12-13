import { time } from '@aurafit/core';

import { planKgOn, type DayPoint, type PlanLine } from './weightTrendView';

/**
 * Geometry of the weight chart (PRG-08): smooth trend line + area, scale dots, the dashed plan
 * line, kg / date labels and the columns used for tap / drag selection. 7 and 30 days are drawn
 * per day; 3 months and 1 year select (and draw the scale dots) per Monday–Sunday week.
 */

type LocalDate = string;

export type WeightRange = '7' | '30' | '90' | '365';
export const WEIGHT_RANGES: readonly WeightRange[] = ['7', '30', '90', '365'];
export const RANGE_DAYS: Record<WeightRange, number> = { '7': 7, '30': 30, '90': 90, '365': 365 };

export type ChartBox = { width: number; height: number; padLeft: number; padRight: number; padTop: number; padBottom: number };
export const CHART_PAD = { padLeft: 32, padRight: 4, padTop: 10, padBottom: 26 } as const;

export type Pt = { x: number; y: number };

export type ChartColumn = {
  key: string;
  x0: number;
  x1: number;
  /** Day (daily) or Monday (weekly). */
  start: LocalDate;
  end: LocalDate;
  /** Daily: scale weight; weekly: mean of the week's readings. */
  weightKg: number | null;
  /** Daily: trend that day; weekly: trend on the week's last shown day. */
  trendKg: number | null;
  /** Weigh-in days in the column. */
  count: number;
  /** Centre of the column and the trend point there (selection ring). */
  cx: number;
  trendY: number | null;
};

export type XLabel = { x: number; date: LocalDate; kind: 'weekday' | 'dayMonth' };

export type ChartModel = {
  range: WeightRange;
  weekly: boolean;
  from: LocalDate;
  to: LocalDate;
  /** First day with data inside the range (≥ from), null when the range is empty. */
  dataFrom: LocalDate | null;
  yTicks: { y: number; kg: number }[];
  /** Step between kg ticks (0.5, 1 or 2). */
  step: number;
  trendSegments: Pt[][];
  dots: (Pt & { key: string; kg: number })[];
  plan: { a: Pt; b: Pt } | null;
  columns: ChartColumn[];
  xLabels: XLabel[];
  /** Width of the empty part before the first weigh-in (3 months / 1 year). */
  blankWidth: number;
  plotTop: number;
  plotBottom: number;
};

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** First day drawn for a range: 1 year starts at the first weigh-in (at least a week shown). */
export function rangeStart(range: WeightRange, today: LocalDate, first: LocalDate | null): LocalDate {
  const full = time.addDays(today, -(RANGE_DAYS[range] - 1));
  if (range !== '365' || !first) return full;
  return time.minDate(time.maxDate(full, first), time.addDays(today, -6));
}

/** Smooth path through the points (Catmull-Rom as cubic Béziers). */
export function smoothPath(pts: readonly Pt[]): string {
  if (pts.length === 0) return '';
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(pts[0]!.x)} ${f(pts[0]!.y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    d += `C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

/** Area under a smooth segment down to `baseY`. */
export function areaPath(pts: readonly Pt[], baseY: number): string {
  if (pts.length < 2) return '';
  const f = (n: number) => n.toFixed(1);
  return `${smoothPath(pts)}L${f(pts[pts.length - 1]!.x)} ${f(baseY)}L${f(pts[0]!.x)} ${f(baseY)}Z`;
}

/** kg axis: step 0.5 / 1 / 2 by span, at least 2 steps, 0.15 kg breathing room. */
export function kgAxis(values: readonly number[]): { lo: number; hi: number; step: number } {
  if (values.length === 0) return { lo: 0, hi: 1, step: 0.5 };
  const mn = Math.min(...values);
  const mx = Math.max(...values);
  const span = mx - mn;
  const step = span <= 1.6 ? 0.5 : span <= 4 ? 1 : 2;
  const lo = Math.floor((mn - 0.15) / step) * step;
  let hi = Math.ceil((mx + 0.15) / step) * step;
  if ((hi - lo) / step < 2) hi = lo + 2 * step;
  return { lo, hi, step };
}

export function weightChartModel(
  input: { days: readonly DayPoint[]; today: LocalDate; plan: PlanLine | null; showTrend: boolean },
  range: WeightRange,
  box: ChartBox,
): ChartModel {
  const { days, today } = input;
  const first = days[0]?.date ?? null;
  const from = rangeStart(range, today, first);
  const to = today;
  const n = time.diffDays(from, to) + 1;
  const weekly = range === '90' || range === '365';
  const plotLeft = box.padLeft;
  const plotRight = box.width - box.padRight;
  const plotTop = box.padTop;
  const plotBottom = box.height - box.padBottom;
  const cw = (plotRight - plotLeft) / n;
  const X = (d: LocalDate) => plotLeft + (time.diffDays(from, d) + 0.5) * cw;

  const byDate = new Map(days.map((p) => [p.date, p]));
  const inRange = days.filter((p) => time.compareDates(p.date, from) >= 0 && time.compareDates(p.date, to) <= 0);
  const dataFrom = inRange[0]?.date ?? null;

  // Weekly buckets (Monday → Sunday) clipped to the range.
  type Bucket = { start: LocalDate; end: LocalDate; a: LocalDate; b: LocalDate; vals: number[]; trend: number | null };
  const buckets: Bucket[] = [];
  if (weekly) {
    for (let ws = time.startOfWeek(from); time.compareDates(ws, to) <= 0; ws = time.addDays(ws, 7)) {
      const we = time.addDays(ws, 6);
      const a = time.maxDate(ws, from);
      const b = time.minDate(we, to);
      const pts = time.datesBetween(a, b).map((d) => byDate.get(d)).filter((p): p is DayPoint => p != null);
      const vals = pts.flatMap((p) => (p.weightKg != null ? [p.weightKg] : []));
      const lastTrend = [...pts].reverse().find((p) => p.trendKg != null)?.trendKg ?? null;
      buckets.push({ start: ws, end: we, a, b, vals, trend: input.showTrend ? lastTrend : null });
    }
  }

  // Y axis over everything drawn.
  const values: number[] = [];
  if (weekly) for (const bk of buckets) if (bk.vals.length) values.push(mean(bk.vals));
  for (const p of inRange) {
    if (!weekly && p.weightKg != null) values.push(p.weightKg);
    if (input.showTrend && p.trendKg != null) values.push(p.trendKg);
  }
  let planA: { d: LocalDate; kg: number } | null = null;
  let planB: { d: LocalDate; kg: number } | null = null;
  if (input.showTrend && input.plan && time.compareDates(input.plan.from, to) <= 0) {
    const a = time.maxDate(input.plan.from, from);
    const kgA = planKgOn(input.plan, a);
    const kgB = planKgOn(input.plan, to);
    if (kgA != null && kgB != null) {
      planA = { d: a, kg: kgA };
      planB = { d: to, kg: kgB };
      values.push(kgA, kgB);
    }
  }
  const { lo, hi, step } = kgAxis(values);
  const Y = (kg: number) => plotTop + ((hi - kg) / (hi - lo)) * (plotBottom - plotTop);
  const yTicks: { y: number; kg: number }[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) yTicks.push({ y: Y(v), kg: Math.round(v * 10) / 10 });

  // Trend segments (break at hidden days).
  const trendSegments: Pt[][] = [];
  if (input.showTrend) {
    let cur: Pt[] = [];
    for (const p of inRange) {
      if (p.trendKg != null) cur.push({ x: X(p.date), y: Y(p.trendKg) });
      else if (cur.length) {
        trendSegments.push(cur);
        cur = [];
      }
    }
    if (cur.length) trendSegments.push(cur);
  }

  const dots: ChartModel['dots'] = [];
  const columns: ChartColumn[] = [];
  if (!weekly) {
    for (const d of time.datesBetween(from, to)) {
      const p = byDate.get(d);
      const x = X(d);
      if (p?.weightKg != null) dots.push({ key: d, x, y: Y(p.weightKg), kg: p.weightKg });
      const trendKg = input.showTrend ? (p?.trendKg ?? null) : null;
      columns.push({
        key: d,
        x0: x - cw / 2,
        x1: x + cw / 2,
        start: d,
        end: d,
        weightKg: p?.weightKg ?? null,
        trendKg,
        count: p?.weightKg != null ? 1 : 0,
        cx: x,
        trendY: trendKg != null ? Y(trendKg) : null,
      });
    }
  } else {
    for (const bk of buckets) {
      const x0 = X(bk.a) - cw / 2;
      const x1 = X(bk.b) + cw / 2;
      const cx = (x0 + x1) / 2;
      const avg = bk.vals.length ? Math.round(mean(bk.vals) * 10) / 10 : null;
      if (avg != null) dots.push({ key: bk.start, x: cx, y: Y(avg), kg: avg });
      columns.push({
        key: bk.start,
        x0,
        x1,
        start: bk.start,
        end: bk.end,
        weightKg: avg,
        trendKg: bk.trend,
        count: bk.vals.length,
        cx,
        trendY: bk.trend != null ? Y(bk.trend) : null,
      });
    }
  }

  // Date labels.
  let xLabels: XLabel[] = [];
  if (range === '7') xLabels = time.datesBetween(from, to).map((d) => ({ x: X(d), date: d, kind: 'weekday' as const }));
  else if (range === '30') xLabels = [22, 15, 8, 1].map((back) => time.addDays(today, -back)).map((d) => ({ x: X(d), date: d, kind: 'dayMonth' as const }));
  else {
    const starts = time.datesBetween(from, to).filter((d) => d.endsWith('-01'));
    const every = Math.max(1, Math.ceil(starts.length / 4));
    xLabels = starts
      .filter((_, i) => (starts.length - 1 - i) % every === 0)
      .map((d) => ({ x: X(d), date: d, kind: 'dayMonth' as const }));
  }

  const blankWidth = dataFrom && weekly ? Math.max(0, time.diffDays(from, dataFrom) * cw) : 0;
  return {
    range,
    weekly,
    from,
    to,
    dataFrom,
    yTicks,
    step,
    trendSegments,
    dots,
    plan: planA && planB ? { a: { x: X(planA.d), y: Y(planA.kg) }, b: { x: X(planB.d), y: Y(planB.kg) } } : null,
    columns,
    xLabels,
    blankWidth,
    plotTop,
    plotBottom,
  };
}

/** Index of the column under `x` (clamped to the first / last column), -1 without columns. */
export function columnAt(columns: readonly ChartColumn[], x: number): number {
  if (columns.length === 0) return -1;
  if (x <= columns[0]!.x0) return 0;
  for (let i = 0; i < columns.length; i++) if (x < columns[i]!.x1) return i;
  return columns.length - 1;
}
