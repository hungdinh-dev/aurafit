import { time } from '@aurafit/core';

import type { DayPoint, PlanLine } from '@/features/health/weightTrendView';

import { monthName, monthPart, pathChart, type PathChartBox } from '../pathChart';

const START = '2026-12-07';
const day = (n: number) => time.addDays(START, n);
const LOSE: PlanLine = { from: START, fromKg: 70, to: day(84), toKg: 66 };
const GAIN: PlanLine = { from: START, fromKg: 60, to: day(84), toKg: 63 };
const BOX: PathChartBox = { width: 311, height: 122, textSize: 12, nowWidth: 95, endWidth: 115, planWidth: 52 };

const daysOf = (n: number, kg: (d: number) => number | null): DayPoint[] =>
  Array.from({ length: n + 1 }, (_, i) => ({ date: day(i), weightKg: null, trendKg: kg(i) }));
const chart = (plan: PlanLine, days: DayPoint[], box = BOX) => pathChart({ plan, days, today: days.at(-1)!.date }, box)!;

/** Texts as boxes: [left, right, top, bottom]. */
const boxes = (m: NonNullable<ReturnType<typeof pathChart>>, box = BOX) => {
  const k = box.textSize / 12;
  const at = (x: number, y: number, width: number) => [x, x + width, y - 10 * k, y + 3 * k];
  return {
    now: at(m.nowLabel.x, m.nowLabel.y, box.nowWidth),
    end: at(m.endLabel.x - box.endWidth, m.endLabel.y, box.endWidth),
    ...(m.planLabel ? { plan: at(m.planLabel.x, m.planLabel.y, box.planWidth) } : null),
  };
};
const overlap = (a: number[], b: number[]) => a[0]! < b[1]! && b[0]! < a[1]! && a[2]! < b[3]! && b[2]! < a[3]!;

describe('pathChart', () => {
  it('draws the plan over the whole width and the trend on the same scale', () => {
    const m = chart(LOSE, daysOf(22, (d) => 70 - 0.06 * d));
    expect(m.plan.a).toEqual({ x: 8, y: 14 });
    expect(m.plan.b).toEqual({ x: 303, y: 98 });
    expect(m.trend).toHaveLength(1);
    expect(m.now).toMatchObject({ date: day(22), kg: expect.closeTo(68.68) });
    expect(m.now.x).toBeCloseTo(8 + (22 / 84) * 295);
    // Below the plan line, as drawn: today's text goes under the dot.
    expect(m.nowLabel.y).toBeGreaterThan(m.now.y + 15);
    expect(m.planLabel!.y).toBeLessThan(m.now.y);
  });

  it('puts the text of today above the dot when the weight is above the plan', () => {
    const m = chart(LOSE, daysOf(30, (d) => 70 - 0.02 * d));
    expect(m.nowLabel.y).toBeLessThan(m.now.y);
  });

  it('breaks the trend where nothing was weighed', () => {
    const m = chart(LOSE, daysOf(20, (d) => (d > 8 && d < 14 ? null : 70 - 0.05 * d)));
    expect(m.trend.map((s) => s.length)).toEqual([9, 7]);
  });

  it('stands on the last day with a trend', () => {
    expect(chart(LOSE, daysOf(20, (d) => (d > 15 ? null : 70))).now.date).toBe(day(15));
  });

  it('has nothing to draw without a trend since the plan began', () => {
    expect(pathChart({ plan: LOSE, days: daysOf(5, () => null), today: day(5) }, BOX)).toBeNull();
    expect(pathChart({ plan: LOSE, days: [], today: day(5) }, BOX)).toBeNull();
  });

  it('goes on after the target date', () => {
    const m = chart(LOSE, daysOf(100, (d) => 70 - 0.03 * d));
    expect(m.now.x).toBe(303);
    expect(m.plan.b.x).toBeLessThan(303);
    expect(m.planLabel).toBeNull();
  });

  it('keeps every text inside and apart, on any day, faster or slower, at any width', () => {
    for (const [width, k] of [[256, 1], [311, 1], [400, 1], [256, 1.25], [311, 1.25]] as const) {
      const box = { width, height: 122, textSize: 12 * k, nowWidth: 95 * k, endWidth: 115 * k, planWidth: 52 * k };
      for (const plan of [LOSE, GAIN]) {
        const planned = (plan.toKg - plan.fromKg) / 84;
        for (const speed of [-0.5, 0, 0.5, 1, 1.6]) {
          for (let n = 0; n <= 90; n += 5) {
            const m = chart(plan, daysOf(n, (d) => plan.fromKg + planned * speed * d), box);
            const where = `${width} text ×${k} ${plan.toKg} ×${speed} day ${n}`;
            const all = boxes(m, box);
            for (const [left, right, top, bottom] of Object.values(all) as [number, number, number, number][]) {
              expect({ where, ok: left >= 0 && right <= width && top >= -2 && bottom <= 122 }).toEqual({ where, ok: true });
            }
            expect({ where, hit: overlap(all.now, all.end) }).toEqual({ where, hit: false });
            if (all.plan) expect({ where, hit: overlap(all.now, all.plan) || overlap(all.end, all.plan) }).toEqual({ where, hit: false });
          }
        }
      }
    }
  });
});

describe('monthName', () => {
  it('is written as inside a sentence', () => {
    const may = new Date(2027, 4, 5);
    expect([monthName(may, 'vi-VN', false), monthName(may, 'vi-VN', true)]).toEqual(['tháng 5', 'tháng 5 năm 2027']);
    expect([monthName(may, 'en-GB', false), monthName(may, 'en-GB', true)]).toEqual(['May', 'May 2027']);
  });
});

describe('monthPart', () => {
  it('splits a month in three', () => {
    expect(['2027-02-01', '2027-02-10', '2027-02-11', '2027-02-20', '2027-02-21', '2027-02-28'].map(monthPart)).toEqual([
      'early', 'early', 'mid', 'mid', 'late', 'late',
    ]);
  });
});
