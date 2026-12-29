import { canShiftPeriod, fromStatsParams, periodFor, periodForRange, shiftPeriod } from '../period';
import { macroSplit, percentages, summarizeRange, summarizeYear, weightTrendDeficit, yearBuckets, type StatsDay } from '../stats';

const TODAY = '2026-12-12';
const d = (day: string, intake: number | null, deficit: number | null = intake === null ? null : intake - 2058, target = 1510): StatsDay => ({
  day,
  logged: intake !== null,
  intakeKcal: intake ?? 0,
  targetKcal: target,
  deficitKcal: deficit,
});

describe('summarizeRange (FR-12)', () => {
  // Week 7–13/12: T6 not logged, T7 today (provisional), CN ahead.
  const week = [
    d('2026-12-07', 1850),
    d('2026-12-08', 2120),
    d('2026-12-09', 1900, -458, 1810),
    d('2026-12-10', 1400),
    d('2026-12-11', null),
    d('2026-12-12', 1420),
    d('2026-12-13', null),
  ];

  it('averages only logged, closed days and counts 1 unlogged day (AC-4)', () => {
    const s = summarizeRange(week, TODAY);
    expect(s.counted).toBe(4);
    expect(s.unlogged).toBe(1);
    expect(s.avgIntakeKcal).toBe(Math.round((1850 + 2120 + 1900 + 1400) / 4));
    expect(s.avgDeficitKcal).toBe(Math.round((1850 - 2058 + (2120 - 2058) - 458 + (1400 - 2058)) / 4));
    expect(s.inTarget).toBe(1);
  });

  it('never counts an unlogged day as a deficit', () => {
    const s = summarizeRange([d('2026-12-10', null), d('2026-12-11', 1500)], TODAY);
    expect(s.avgDeficitKcal).toBe(1500 - 2058);
    expect(s.avgIntakeKcal).toBe(1500);
  });

  it('compares whole kcal with the target, as the bars show them', () => {
    expect(summarizeRange([d('2026-12-10', 1510.4), d('2026-12-11', 1510.6)], TODAY).inTarget).toBe(1);
  });

  it('ignores days before the account start (BR-7)', () => {
    expect(summarizeRange(week, TODAY, '2026-12-09').unlogged).toBe(1);
    expect(summarizeRange(week, TODAY, '2026-12-09').counted).toBe(2);
  });

  it('is empty without logged closed days', () => {
    const s = summarizeRange([d(TODAY, 1200)], TODAY);
    expect(s).toEqual({ avgIntakeKcal: null, avgDeficitKcal: null, inTarget: 0, counted: 0, unlogged: 0 });
  });
});

describe('yearBuckets (BR-8)', () => {
  const days = [d('2026-10-03', 2200), d('2026-10-04', 2000), d('2026-11-10', 1500), d('2026-12-01', 1800), d(TODAY, 900)];

  it('averages each month over its logged closed days', () => {
    const b = yearBuckets(2026, days, TODAY, '2026-09-15');
    expect(b).toHaveLength(12);
    expect(b[9]!.avgIntakeKcal).toBe(2100);
    expect(b[9]!.status).toBe('data');
    expect(b[11]!.avgIntakeKcal).toBe(1800); // today left out
    expect(b[11]!.current).toBe(true);
  });

  it('marks months before the account, without data, and ahead', () => {
    const b = yearBuckets(2026, days, TODAY, '2026-09-15');
    expect(b[7]!.status).toBe('beforeStart');
    expect(b[8]!.status).toBe('empty'); // September: account started, nothing logged
    const ahead = yearBuckets(2026, days, '2026-11-20', '2026-09-15');
    expect(ahead[11]!.status).toBe('future');
  });

  it('the current month on its first day is pending, not empty', () => {
    expect(yearBuckets(2026, [], '2026-12-01', '2026-11-01')[11]!.status).toBe('pending');
  });

  it('summarizes months in target and months without data', () => {
    const s = summarizeYear(yearBuckets(2026, days, TODAY, '2026-09-15'));
    expect(s.counted).toBe(3);
    expect(s.inTarget).toBe(1); // November 1500 ≤ 1510
    expect(s.empty).toBe(1);
  });
});

describe('weightTrendDeficit (BR-5a)', () => {
  it('turns the trend change into kcal per day', () => {
    const weighIns = [
      { date: '2026-11-20', weightKg: 80 },
      { date: '2026-12-06', weightKg: 80 },
      { date: '2026-12-13', weightKg: 79 },
    ];
    const r = weightTrendDeficit(weighIns, '2026-12-07', '2026-12-13')!;
    // Trend: 80 until 6/12; 7 days later the weigh-in closes 1 − 0.9⁷ of the 1 kg gap ⇒ −0.52 kg.
    expect(r.changeKg).toBeCloseTo(-0.52);
    expect(r.days).toBe(7);
    expect(r.kcalPerDay).toBe(Math.round((-0.52 * 7700) / 7));
  });

  it('needs two weigh-ins and a week', () => {
    expect(weightTrendDeficit([{ date: '2026-12-10', weightKg: 80 }], '2026-12-07', '2026-12-13')).toBeNull();
    expect(
      weightTrendDeficit(
        [
          { date: '2026-12-10', weightKg: 80 },
          { date: '2026-12-12', weightKg: 79.5 },
        ],
        '2026-12-10',
        '2026-12-12'
      )
    ).toBeNull();
  });
});

describe('macroSplit', () => {
  it('compares energy shares with the target (4/4/9)', () => {
    const s = macroSplit({ carb_g: 150, protein_g: 100, fat_g: 40 }, { carb_g: 165, protein_g: 118, fat_g: 42 });
    expect(s.actual!.carb + s.actual!.protein + s.actual!.fat).toBeCloseTo(1);
    expect(percentages(s.actual!)).toEqual({ carb: 44, protein: 29, fat: 27 });
    expect(s.target).not.toBeNull();
    expect(macroSplit({ carb_g: 0, protein_g: 0, fat_g: 0 }, null)).toEqual({ actual: null, target: null });
  });

  it('percentages always add up to 100', () => {
    const p = percentages({ carb: 1 / 3, protein: 1 / 3, fat: 1 / 3 });
    expect(p.carb + p.protein + p.fat).toBe(100);
  });
});

describe('Stats periods (FR-11)', () => {
  it('builds the week, month and year around a day', () => {
    expect(periodFor('week', TODAY)).toEqual({ mode: 'week', from: '2026-12-07', to: '2026-12-13' });
    expect(periodFor('month', TODAY)).toEqual({ mode: 'month', from: '2026-12-01', to: '2026-12-31' });
    expect(periodFor('year', TODAY)).toEqual({ mode: 'year', from: '2026-01-01', to: '2026-12-31' });
  });

  it('moves to the previous / next period and stops at the current one', () => {
    expect(shiftPeriod(periodFor('month', TODAY), -1)).toEqual({ mode: 'month', from: '2026-11-01', to: '2026-11-30' });
    expect(shiftPeriod(periodFor('day', TODAY), -1).from).toBe('2026-12-11');
    expect(shiftPeriod({ mode: 'custom', from: '2026-12-06', to: TODAY }, -1)).toEqual({
      mode: 'custom',
      from: '2026-11-29',
      to: '2026-12-05',
    });
    expect(canShiftPeriod(periodFor('week', TODAY), 1, TODAY)).toBe(false);
    expect(canShiftPeriod(periodFor('week', '2026-12-01'), 1, TODAY)).toBe(true);
    expect(canShiftPeriod(periodFor('week', TODAY), -1, TODAY, '2026-12-05')).toBe(true);
    expect(canShiftPeriod(periodFor('week', TODAY), -1, TODAY, '2026-12-07')).toBe(false);
  });

  it('maps a picked range to a period (FR-10, AC-6)', () => {
    expect(periodForRange('2026-12-06', TODAY, TODAY)).toEqual({ mode: 'custom', from: '2026-12-06', to: TODAY });
    expect(periodForRange('2026-12-01', TODAY, TODAY)).toEqual({ mode: 'month', from: '2026-12-01', to: '2026-12-31' });
    expect(periodForRange('2026-11-30', '2026-12-06', TODAY).mode).toBe('week');
  });

  it('reads route params, defaulting to this week (FR-14)', () => {
    expect(fromStatsParams({}, TODAY)).toEqual(periodFor('week', TODAY));
    expect(fromStatsParams({ mode: 'custom', from: '2026-12-06', to: TODAY }, TODAY).mode).toBe('custom');
    expect(fromStatsParams({ mode: 'custom', from: 'nope' }, TODAY)).toEqual(periodFor('week', TODAY));
    expect(fromStatsParams({ mode: 'day', from: '2026-12-10' }, TODAY)).toEqual({ mode: 'day', from: '2026-12-10', to: '2026-12-10' });
  });
});
