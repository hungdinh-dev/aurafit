import type { DayEnergyRow } from '@/features/energy/energyRows';
import { figuresOf } from '@/features/today/summary';

import type { TabRange } from '../chart';
import { averageIntake, intakePoints, intakeWindow, macroTotals, periodStart, withIntake, type IntakeBucket, type IntakePeriod } from '../intake';
import { summarizeRange, yearBuckets } from '../stats';

// A Friday.
const TODAY = '2026-12-18';

const food = (start: string, kcal: number, days = 1): IntakePeriod => ({
  start,
  days,
  kcal,
  protein_g: kcal / 20,
  carb_g: kcal / 10,
  fat_g: kcal / 40,
});

/** Sample meals: gaps are days without food. Uneven kcal, so a rounded step in between would show. */
const MEALS = [
  food('2025-12-30', 2101.4),
  food('2026-10-31', 1890.6),
  food('2026-11-02', 2004.35),
  food('2026-11-30', 1777.7),
  food('2026-12-01', 2222.2),
  food('2026-12-02', 1999.9),
  food('2026-12-13', 2500.5),
  food('2026-12-14', 1803.3),
  food('2026-12-16', 2090.45),
  food('2026-12-17', 1911.1),
  food(TODAY, 640),
];

/** What the `intake_series` RPC answers: sums per period, no row without food. */
function rpc(from: string, to: string, bucket: IntakeBucket): IntakePeriod[] {
  const out = new Map<string, IntakePeriod>();
  for (const m of MEALS) {
    if (m.start < from || m.start > to) continue;
    const start = periodStart(bucket, m.start);
    const p = out.get(start) ?? food(start, 0, 0);
    out.set(start, {
      start,
      days: p.days + 1,
      kcal: p.kcal + m.kcal,
      protein_g: p.protein_g + m.protein_g,
      carb_g: p.carb_g + m.carb_g,
      fat_g: p.fat_g + m.fat_g,
    });
  }
  return [...out.values()];
}

/** The Tiến độ tab. */
function tab(range: TabRange, minDay: string | null = null) {
  const win = intakeWindow(range, TODAY, minDay);
  return intakePoints(rpc(win.from, win.to, win.bucket), 'kcal', win, TODAY);
}

const energyRow = (day: string): DayEnergyRow => ({
  day,
  tdeeKcal: 2400,
  planTargetKcal: 2000,
  activeKcal: 0,
  device: false,
  usual: { usualKcal: 0, days: 0, source: 'fallback' } as unknown as DayEnergyRow['usual'],
  bonus: { bonusKcal: 0 } as unknown as DayEnergyRow['bonus'],
  // What the energy hooks read on their own: must not reach the page.
  intakeKcal: 9999,
  logged: true,
  energy: null,
});

/** The Stats page: the days of a period with their food, up to today. */
function statsDays(from: string, to: string) {
  const byDay = new Map(rpc(from, to, 'day').map((r) => [r.start, r]));
  const days: string[] = [];
  for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) days.push(d);
  return days.map((d) => figuresOf(withIntake(energyRow(d), byDay.get(d))));
}

describe('intakeWindow', () => {
  it('reads the daily ranges up to today', () => {
    expect(intakeWindow('thisWeek', TODAY)).toMatchObject({ bucket: 'day', from: '2026-12-14', to: TODAY });
    expect(intakeWindow('thisWeek', TODAY).starts).toHaveLength(7);
    const fortnight = intakeWindow('day', TODAY);
    expect(fortnight).toMatchObject({ bucket: 'day', from: '2026-12-05', to: TODAY });
    expect(fortnight.starts).toHaveLength(14);
  });

  it('reads whole weeks, months and years up to yesterday', () => {
    const weeks = intakeWindow('week', TODAY);
    expect(weeks).toMatchObject({ bucket: 'week', from: '2026-10-26', to: '2026-12-17' });
    expect(weeks.starts).toHaveLength(8);
    expect(weeks.starts.at(-1)).toBe('2026-12-14');
    expect(intakeWindow('month', TODAY).starts).toEqual([
      '2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01',
      '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01',
    ]);
    expect(intakeWindow('year', TODAY).starts).toEqual(['2022-01-01', '2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01']);
  });

  it('starts no new period on its first day: nothing in it is closed yet', () => {
    expect(intakeWindow('week', '2026-12-14').starts.at(-1)).toBe('2026-12-07');
    expect(intakeWindow('month', '2027-01-01').starts.at(-1)).toBe('2026-12-01');
    expect(intakeWindow('year', '2027-01-01').starts.at(-1)).toBe('2026-01-01');
  });

  it('never reads before the account start', () => {
    expect(intakeWindow('month', TODAY, '2026-11-05').from).toBe('2026-11-05');
    expect(intakeWindow('thisWeek', TODAY, '2026-11-05').from).toBe('2026-12-14');
  });
});

describe('intakePoints', () => {
  it('shows a day without food as a gap and today as provisional', () => {
    const { points, avg } = tab('thisWeek');
    expect(points.map((p) => p.value)).toEqual([1803.3, null, 2090.45, 1911.1, 640, null, null]);
    expect(points.map((p) => p.live)).toEqual([false, false, false, false, true, false, false]);
    expect(avg).toBeCloseTo((1803.3 + 2090.45 + 1911.1) / 3);
  });

  it('has no average while only today is logged', () => {
    const win = intakeWindow('thisWeek', '2026-12-14');
    const { points, avg } = intakePoints([food('2026-12-14', 900)], 'kcal', win, '2026-12-14');
    expect(avg).toBeNull();
    expect(points[0]).toEqual({ key: '2026-12-14', value: 900, live: true });
  });

  it('drops the empty periods before the first one with food and keeps later gaps', () => {
    const { points } = tab('week');
    expect(points[0]!.key).toBe('2026-10-26');
    expect(points.find((p) => p.key === '2026-11-09')!.value).toBeNull();
    expect(tab('month').points.map((p) => p.key)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
    expect(intakePoints([], 'kcal', intakeWindow('week', TODAY), TODAY)).toEqual({ points: [], avg: null });
  });

  it('weighs periods by their days with food', () => {
    const rows = [food('2026-11-01', 2000, 1), food('2026-12-01', 27000, 9)];
    expect(averageIntake(rows, 'kcal')).toBe(2900);
    expect(averageIntake([], 'kcal')).toBeNull();
  });
});

describe('the same period on both pages', () => {
  const rounded = (v: number | null) => (v === null ? null : Math.round(v));

  it('gives one average for a week', () => {
    const stats = summarizeRange(statsDays('2026-12-14', TODAY), TODAY);
    expect(stats.avgIntakeKcal).toBe(rounded(tab('thisWeek').avg));
    expect(stats.avgIntakeKcal).toBe(rounded(tab('week').points.at(-1)!.value));
  });

  it('gives one average for a month and for a year', () => {
    const month = summarizeRange(statsDays('2026-12-01', TODAY), TODAY);
    expect(month.avgIntakeKcal).toBe(rounded(tab('month').points.at(-1)!.value));

    const days = statsDays('2026-01-01', TODAY);
    expect(summarizeRange(days, TODAY).avgIntakeKcal).toBe(rounded(tab('year').points.at(-1)!.value));
    const months = yearBuckets(2026, days, TODAY).filter((m) => m.status === 'data');
    expect(months.map((m) => [m.start, m.avgIntakeKcal])).toEqual(tab('month').points.map((p) => [p.key, rounded(p.value)]));
  });

  it('leaves the same days out before the account start', () => {
    const minDay = '2026-12-02';
    const month = summarizeRange(statsDays('2026-12-01', TODAY), TODAY, minDay);
    expect(month.avgIntakeKcal).toBe(rounded(tab('month', minDay).points.at(-1)!.value));
  });
});

describe('withIntake', () => {
  it('takes the food of the series, not of the energy row', () => {
    const row = withIntake(energyRow('2026-12-17'), food('2026-12-17', 1911.1));
    expect(row).toMatchObject({ logged: true, intakeKcal: 1911.1 });
    expect(row.energy).toMatchObject({ deficitKcal: 1911 - 2400, targetKcal: 2000 });
  });

  it('a day without food has no deficit', () => {
    const row = withIntake(energyRow('2026-12-15'), undefined);
    expect(row).toMatchObject({ logged: false, intakeKcal: 0 });
    expect(row.energy!.deficitKcal).toBeNull();
    expect(figuresOf(row).deficitKcal).toBeNull();
  });
});

describe('macroTotals', () => {
  it('sums the grams and is null without food', () => {
    expect(macroTotals([food('2026-12-16', 2000), food('2026-12-17', 1000)])).toEqual({ carb_g: 300, protein_g: 150, fat_g: 75 });
    expect(macroTotals([])).toBeNull();
  });
});
