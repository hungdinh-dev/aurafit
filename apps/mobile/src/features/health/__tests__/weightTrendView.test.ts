import { health, time } from '@aurafit/core';

import { columnAt, kgAxis, rangeStart, smoothPath, weightChartModel, CHART_PAD } from '../weightChart';
import {
  checkEntry,
  daySeries,
  parseWeightInput,
  planKgOn,
  planLine,
  trendAfter,
  weekRows,
  weightView,
  type WeightGoalInput,
} from '../weightTrendView';

const TODAY = '2026-12-13'; // Sunday

/** Daily weigh-ins from `start`, weight = f(dayIndex); `skip` drops days. */
function series(start: string, days: number, f: (i: number) => number, skip: (i: number) => boolean = () => false) {
  return Array.from({ length: days }, (_, i) => i)
    .filter((i) => !skip(i))
    .map((i) => ({ date: time.addDays(start, i), weightKg: f(i) }));
}

/** 60 days losing 0.1 kg/day (0.7 kg/week) ending today. */
const losing = series(time.addDays(TODAY, -59), 60, (i) => 80 - 0.1 * i);

describe('daySeries', () => {
  it('runs from the first weigh-in to today and breaks the trend after ≥ 3 missing days', () => {
    const w = [
      { date: '2026-12-01', weightKg: 80 },
      { date: '2026-12-02', weightKg: 80 },
      // 03, 04 missing (2 days): kept
      { date: '2026-12-05', weightKg: 79.8 },
      // 06, 07, 08 missing (3 days): hidden
      { date: '2026-12-09', weightKg: 79.6 },
    ];
    const d = daySeries(w, '2026-12-10');
    expect(d[0]!.date).toBe('2026-12-01');
    expect(d.at(-1)!.date).toBe('2026-12-10');
    const byDate = new Map(d.map((p) => [p.date, p]));
    expect(byDate.get('2026-12-03')!.trendKg).not.toBeNull();
    expect(byDate.get('2026-12-04')!.trendKg).not.toBeNull();
    expect(byDate.get('2026-12-06')!.trendKg).toBeNull();
    expect(byDate.get('2026-12-08')!.trendKg).toBeNull();
    expect(byDate.get('2026-12-09')!.trendKg).not.toBeNull();
    // single trailing missing day is still drawn
    expect(byDate.get('2026-12-10')!.trendKg).not.toBeNull();
    expect(byDate.get('2026-12-10')!.weightKg).toBeNull();
  });
});

describe('weightView', () => {
  it('few data: no trend below 3 weigh-ins', () => {
    const v = weightView(
      [
        { date: '2026-12-12', weightKg: 73.9 },
        { date: TODAY, weightKg: 73.6 },
      ],
      TODAY,
    );
    expect(v.count).toBe(2);
    expect(v.hasTrend).toBe(false);
    expect(v.trendKg).toBeNull();
    expect(v.last).toEqual({ date: TODAY, weightKg: 73.6 });
    expect(v.insight.key).toBe('few');
    expect(v.change7).toBeNull();
    expect(v.rateKgPerWeek).toBeNull();
  });

  it('empty input', () => {
    const v = weightView([], TODAY);
    expect(v.days).toEqual([]);
    expect(v.last).toBeNull();
    expect(v.weeks).toHaveLength(6);
    expect(v.insight.key).toBe('few');
  });

  it('stale: trend kept, rate dropped when fewer than 3 weigh-ins in 14 days', () => {
    const w = series('2026-10-01', 20, (i) => 80 - 0.05 * i).concat([{ date: TODAY, weightKg: 78 }]);
    const v = weightView(w, TODAY);
    expect(v.hasTrend).toBe(true);
    expect(v.recentCount).toBe(1);
    expect(v.stale).toBe(true);
    expect(v.trendKg).not.toBeNull();
    expect(v.rateKgPerWeek).toBeNull();
    expect(v.direction).toBeNull();
    expect(v.insight.key).toBe('stale');
  });

  it('changes over 7 / 30 days are measured on the trend', () => {
    const v = weightView(losing, TODAY);
    const pts = health.weightTrend(losing, { until: TODAY });
    const t = health.trendOn(pts, TODAY)!;
    expect(v.trendKg).toBe(t);
    expect(v.change7!.kg).toBeCloseTo(t - health.trendOn(pts, time.addDays(TODAY, -7))!, 2);
    expect(v.change7!.fromDate).toBe('2026-12-06');
    expect(v.change30!.kg).toBeCloseTo(t - health.trendOn(pts, time.addDays(TODAY, -30))!, 2);
    expect(v.change7!.kg).toBeLessThan(0);
    expect(v.change7!.tone).toBe('good');
  });

  it('rate kg/week and %/week over the last 14 days, direction and band', () => {
    const v = weightView(losing, TODAY);
    const pts = health.weightTrend(losing, { until: TODAY });
    const expected = ((health.trendOn(pts, TODAY)! - health.trendOn(pts, time.addDays(TODAY, -14))!) / 14) * 7;
    expect(v.rateKgPerWeek).toBeCloseTo(expected, 3);
    // EMA lags a linear loss a little but approaches 0.7 kg/week
    expect(v.rateKgPerWeek!).toBeLessThan(-0.6);
    expect(v.ratePctPerWeek).toBeCloseTo((v.rateKgPerWeek! / v.trendKg!) * 100, 2);
    expect(v.direction).toBe('down');
    expect(v.tone).toBe('good');
    expect(v.band!.inBand).toBe(true);
    expect(v.band!.position).toBeCloseTo(Math.abs(v.ratePctPerWeek!) / 1.5, 5);
  });

  it('flat and gaining without a goal', () => {
    const flat = weightView(series(time.addDays(TODAY, -29), 30, () => 75), TODAY);
    expect(flat.direction).toBe('flat');
    expect(flat.insight.key).toBe('flat');
    expect(flat.tone).toBe('neutral');

    // 3 weeks rising ~0.4 kg/week after a flat month
    const up = series(time.addDays(TODAY, -55), 56, (i) => (i < 35 ? 75 : 75 + 0.06 * (i - 35)));
    const v = weightView(up, TODAY);
    expect(v.direction).toBe('up');
    expect(v.tone).toBe('warn');
    expect(v.band!.tone).toBe('warn');
    expect(v.insight.key).toBe('upStreak');
    expect(v.insight.weeks).toBeGreaterThanOrEqual(2);
    expect(v.insight.changes!.every((c) => c > 0)).toBe(true);
  });

  it('remaining to goal and ETA from the observed rate (eta.ts), delay vs the target date', () => {
    const goal: WeightGoalInput = { targetKg: 67, targetDate: '2027-02-15', startDate: '2026-11-08', plannedKgPerWeek: -0.7 };
    const v = weightView(losing, TODAY, goal);
    expect(v.goal!.remainingKg).toBeCloseTo(Math.abs(v.trendKg! - 67), 1);
    expect(v.goal!.towards).toBe('down');
    expect(v.goal!.eta.status).toBe('on_track');
    expect(v.goal!.eta.rateSource).toBe('observed');
    expect(v.goal!.delayDays).toBe(time.diffDays('2027-02-15', v.goal!.eta.date!));
    expect(['onPlan', 'onPlanLate', 'behind', 'ahead']).toContain(v.insight.key);
    // plan line from the goal start (trend there) to 67 kg on the target date
    expect(v.plan!.from).toBe('2026-11-08');
    expect(v.plan!.to).toBe('2027-02-15');
    expect(v.plan!.toKg).toBe(67);
  });

  it('insight keys around the plan', () => {
    const near = weightView(losing, TODAY, { targetKg: 67, targetDate: null, startDate: null, plannedKgPerWeek: -0.7 });
    expect(near.insight.key).toBe('eta');
    expect(near.insight.date).toBe(near.goal!.eta.date);

    const far = weightView(losing, TODAY, { targetKg: 67, targetDate: '2026-12-31', startDate: null, plannedKgPerWeek: -0.7 });
    expect(far.insight.key).toBe('behind');
    expect(far.insight.weeks).toBeGreaterThanOrEqual(1);

    const early = weightView(losing, TODAY, { targetKg: 67, targetDate: '2028-01-01', startDate: null, plannedKgPerWeek: -0.7 });
    expect(early.insight.key).toBe('ahead');

    const reached = weightView(losing, TODAY, { targetKg: 80, targetDate: null, startDate: null, plannedKgPerWeek: -0.5 });
    expect(reached.goal!.eta.status).toBe('reached');
    expect(reached.insight.key).toBe('reached');
  });

  it('gaining goal: losing is "away", gaining is good', () => {
    const v = weightView(losing, TODAY, { targetKg: 85, targetDate: null, startDate: null, plannedKgPerWeek: 0.25 });
    expect(v.goal!.towards).toBe('up');
    expect(v.tone).toBe('warn');
    expect(v.insight.key).toBe('awayDown');
  });

  it('unknown plan: ETA still uses the observed rate', () => {
    const v = weightView(losing, TODAY, { targetKg: 67, targetDate: null, startDate: '2026-11-08', plannedKgPerWeek: null });
    expect(v.goal!.eta.status).toBe('on_track');
    expect(v.plan).toBeNull(); // no target date, no planned pace → no line
  });
});

describe('weekRows', () => {
  it('last 6 Monday–Sunday weeks: mean, change from rounded means, weigh-in count', () => {
    // This week (7–13/12): 3 readings; last week (30/11–6/12): 2 readings.
    const w = [
      { date: '2026-12-07', weightKg: 74.04 },
      { date: '2026-12-09', weightKg: 73.96 },
      { date: '2026-12-13', weightKg: 73.6 },
      { date: '2026-12-01', weightKg: 74.5 },
      { date: '2026-12-04', weightKg: 74.3 },
    ];
    const rows = weekRows(w, TODAY);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ start: '2026-12-07', end: '2026-12-13', current: true, count: 3, avgKg: 73.9 });
    expect(rows[0]!.days).toEqual([true, false, true, false, false, false, true]);
    expect(rows[1]).toMatchObject({ start: '2026-11-30', count: 2, avgKg: 74.4 });
    expect(rows[0]!.changeKg).toBe(-0.5);
    expect(rows[0]!.tone).toBe('good');
    expect(rows[1]!.changeKg).toBeNull(); // nothing the week before
    expect(rows[5]!.avgKg).toBeNull();
  });

  it('does not count days after today', () => {
    const rows = weekRows([{ date: '2026-12-14', weightKg: 70 }], TODAY);
    expect(rows[0]!.count).toBe(0);
  });
});

describe('planLine / planKgOn', () => {
  const pts = health.weightTrend(losing, { until: TODAY });
  it('uses the planned pace when there is no target date', () => {
    const p = planLine(pts, { targetKg: 70, targetDate: null, startDate: '2026-11-08', plannedKgPerWeek: -0.5 }, losing[0]!.date)!;
    expect(p.from).toBe('2026-11-08');
    const weeks = (p.fromKg - 70) / 0.5;
    expect(time.diffDays(p.from, p.to)).toBe(Math.ceil(weeks * 7));
    expect(planKgOn(p, p.from)).toBeCloseTo(p.fromKg, 5);
    expect(planKgOn(p, p.to)).toBeCloseTo(70, 5);
    expect(planKgOn(p, '2026-11-01')).toBeNull();
  });
  it('starts at the first weigh-in when the goal is older', () => {
    const p = planLine(pts, { targetKg: 70, targetDate: '2027-03-01', startDate: '2025-01-01', plannedKgPerWeek: null }, losing[0]!.date)!;
    expect(p.from).toBe(losing[0]!.date);
  });
});

describe('weigh-in sheet helpers', () => {
  it('checkEntry levels (typo warning over 1.5 kg)', () => {
    expect(checkEntry(73.9, 73.94)!.level).toBe('same');
    expect(checkEntry(73.6, 73.94)).toEqual({ diffKg: -0.3, level: 'normal' });
    expect(checkEntry(75.2, 73.94)!.level).toBe('off');
    expect(checkEntry(76.0, 73.94)!.level).toBe('typo');
    expect(checkEntry(73.6, null)).toBeNull();
  });
  it('parseWeightInput accepts comma or dot, rounds and clamps', () => {
    expect(parseWeightInput('73,64')).toBe(73.6);
    expect(parseWeightInput('73.65')).toBe(73.7);
    expect(parseWeightInput('5')).toBe(25);
    expect(parseWeightInput('abc')).toBeNull();
    expect(parseWeightInput('')).toBeNull();
  });
  it('trendAfter moves the trend by α of the difference', () => {
    const w = series('2026-12-01', 12, () => 74);
    expect(trendAfter(w, TODAY, 73, TODAY)).toBeCloseTo(74 + health.TREND_SMOOTHING * (73 - 74), 2);
  });
});

describe('weightChartModel', () => {
  const box = { width: 322, height: 220, ...CHART_PAD };
  const v = weightView(losing, TODAY, { targetKg: 67, targetDate: '2027-02-15', startDate: '2026-11-08', plannedKgPerWeek: -0.7 });
  const input = { days: v.days, today: TODAY, plan: v.plan, showTrend: v.hasTrend };

  it('7 / 30 days: one column per day, weekday / date labels', () => {
    const m7 = weightChartModel(input, '7', box);
    expect(m7.columns).toHaveLength(7);
    expect(m7.weekly).toBe(false);
    expect(m7.xLabels.map((l) => l.kind)).toEqual(Array(7).fill('weekday'));
    expect(m7.dots).toHaveLength(7);
    const m30 = weightChartModel(input, '30', box);
    expect(m30.columns).toHaveLength(30);
    expect(m30.xLabels).toHaveLength(4);
    expect(m30.trendSegments).toHaveLength(1);
    expect(m30.plan).not.toBeNull();
    // every drawn y inside the plot
    for (const d of m30.dots) {
      expect(d.y).toBeGreaterThanOrEqual(m30.plotTop - 0.01);
      expect(d.y).toBeLessThanOrEqual(m30.plotBottom + 0.01);
    }
  });

  it('3 months / 1 year: weekly columns and dots, blank part before the first weigh-in', () => {
    const m90 = weightChartModel(input, '90', box);
    expect(m90.weekly).toBe(true);
    expect(m90.columns.length).toBeGreaterThanOrEqual(13);
    expect(m90.dots.length).toBeLessThanOrEqual(m90.columns.length);
    expect(m90.blankWidth).toBeGreaterThan(0);
    expect(m90.dataFrom).toBe(losing[0]!.date);
    const m365 = weightChartModel(input, '365', box);
    // 1 year starts at the first weigh-in
    expect(m365.from).toBe(losing[0]!.date);
  });

  it('few data: no trend, no plan', () => {
    const few = weightView(series('2026-12-12', 2, () => 74), TODAY);
    const m = weightChartModel({ days: few.days, today: TODAY, plan: null, showTrend: false }, '30', box);
    expect(m.trendSegments).toEqual([]);
    expect(m.plan).toBeNull();
    expect(m.dots).toHaveLength(2);
  });

  it('helpers', () => {
    expect(rangeStart('30', TODAY, null)).toBe('2026-11-14');
    expect(rangeStart('365', TODAY, '2026-12-10')).toBe('2026-12-07'); // at least a week
    expect(kgAxis([73.6, 74.4])).toEqual({ lo: 73, hi: 75, step: 0.5 });
    expect(kgAxis([70, 77]).step).toBe(2);
    expect(smoothPath([{ x: 0, y: 0 }])).toBe('M0.0 0.0');
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 10 }])).toMatch(/^M0\.0 0\.0C/);
    const cols = weightChartModel(input, '7', box).columns;
    expect(columnAt(cols, -100)).toBe(0);
    expect(columnAt(cols, 10_000)).toBe(6);
    expect(columnAt(cols, cols[3]!.cx)).toBe(3);
  });
});
