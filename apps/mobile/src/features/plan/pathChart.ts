/**
 * Geometry of the small chart on the Plan tab (board P6): the planned line from the first weight to
 * the target, the weight trend on top of it, and the places of the three texts. `/progress/weight`
 * draws a range of days, `WeightChart` a forecast; this one shows the whole way. Pure – tested in
 * `__tests__/pathChart.test.ts`.
 */
import { time } from '@aurafit/core';

import type { DayPoint, PlanLine } from '@/features/health/weightTrendView';

export type Pt = { x: number; y: number };

export type PathChartBox = {
  width: number;
  height: number;
  /** Font size of the texts (12 on the board; the user can make text larger). */
  textSize: number;
  /** Widths of the texts, so none of them leaves the chart or covers another. */
  nowWidth: number;
  endWidth: number;
  planWidth: number;
};

export type PathChartModel = {
  plan: { a: Pt; b: Pt };
  /** The trend, broken where nothing was weighed for days. */
  trend: Pt[][];
  /** Last day with a trend: "you are here". */
  now: Pt & { date: string; kg: number };
  /** Left end and baseline of the text at `now`. */
  nowLabel: Pt;
  /** Right end and baseline of the text at the target. */
  endLabel: Pt;
  /** "plan" beside the dotted line (left end, baseline); null when there is no room. */
  planLabel: Pt | null;
};

const SIDE = 8;
const BOARD_TEXT = 12;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function pathChart(input: { plan: PlanLine; days: readonly DayPoint[]; today: string }, box: PathChartBox): PathChartModel | null {
  const { plan, today } = input;
  const days = input.days.filter((d) => d.date >= plan.from && d.date <= today);
  const last = days.findLast((d) => d.trendKg !== null);
  if (!last || last.trendKg === null) return null;

  const scale = box.textSize / BOARD_TEXT;
  const ascent = 10 * scale;
  const descent = 3 * scale;

  const end = time.maxDate(plan.to, last.date);
  const span = Math.max(1, time.diffDays(plan.from, end));
  const kgs = [plan.fromKg, plan.toKg, ...days.flatMap((d) => (d.trendKg === null ? [] : [d.trendKg]))];
  const hi = Math.max(...kgs);
  const range = Math.max(0.1, hi - Math.min(...kgs));
  const losing = plan.toKg < plan.fromKg;
  // Room for the target text: under the line when losing, above it when gaining.
  const pad = losing ? { top: 14, bottom: 4 + 20 * scale } : { top: 10 + 20 * scale, bottom: 12 };
  const X = (date: string) => SIDE + (time.diffDays(plan.from, date) / span) * (box.width - 2 * SIDE);
  const Y = (kg: number) => pad.top + ((hi - kg) / range) * (box.height - pad.top - pad.bottom);

  const a = { x: X(plan.from), y: Y(plan.fromKg) };
  const b = { x: X(plan.to), y: Y(plan.toKg) };
  const planY = (x: number) => a.y + clamp((x - a.x) / Math.max(1, b.x - a.x), 0, 1) * (b.y - a.y);

  const trend: Pt[][] = [];
  let open = false;
  for (const d of days) {
    if (d.trendKg === null) {
      open = false;
      continue;
    }
    if (!open) trend.push([]);
    open = true;
    trend.at(-1)!.push({ x: X(d.date), y: Y(d.trendKg) });
  }
  const now = { x: X(last.date), y: Y(last.trendKg), date: last.date, kg: last.trendKg };

  const endLabel = { x: clamp(b.x + 4, box.endWidth, box.width - 4), y: b.y + (losing ? 4 + 16 * scale : -12) };

  // The text of today goes to the side of the dot the planned line is not on, unless it does not fit there.
  const place = (below: boolean): Pt => {
    const x = clamp(now.x - (below === losing ? 40 : SIDE), SIDE, box.width - box.nowWidth);
    const right = x + box.nowWidth;
    const lines = [planY(x), planY(right), ...trend.flat().filter((p) => p.x >= x && p.x <= right).map((p) => p.y)];
    return {
      x,
      y: below
        ? Math.max(now.y + 11 + ascent, Math.max(...lines) + ascent + 3)
        : Math.min(now.y - 9 - descent, Math.min(...lines) - 3 - descent),
    };
  };
  const fits = (p: Pt) => {
    const besideEnd = p.x > endLabel.x + 6 || p.x + box.nowWidth < endLabel.x - box.endWidth - 6;
    return p.y >= ascent && p.y <= box.height - descent && (besideEnd || Math.abs(p.y - endLabel.y) > ascent + descent + 1);
  };
  const first = now.y >= planY(now.x);
  const nowLabel = [place(first), place(!first)].find(fits) ?? place(first);
  nowLabel.y = clamp(nowLabel.y, ascent, box.height - descent);

  // The free corner is above a falling line and below a rising one; the text of today may be there too.
  const nowAbove = nowLabel.y < now.y;
  const afterNow = nowAbove === losing ? nowLabel.x + box.nowWidth + 10 : 0;
  const planX = Math.max(now.x + (b.x - now.x) * 0.27, afterNow);
  const planLabel = planX + box.planWidth > b.x ? null : { x: planX, y: planY(planX) + (losing ? -14 : 14 + ascent) };

  return { plan: { a, b }, trend, now, nowLabel, endLabel, planLabel };
}

/** "tháng 5" as inside a sentence: on its own Intl writes "Tháng 5". */
export function monthName(date: Date, locale: string, withYear: boolean): string {
  if (withYear) return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
  const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).formatToParts(date);
  return parts.find((p) => p.type === 'month')?.value ?? '';
}

/** "đầu / giữa / cuối tháng": the day of a forecast is not exact. */
export function monthPart(date: string): 'early' | 'mid' | 'late' {
  const day = Number(date.slice(8, 10));
  return day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late';
}
