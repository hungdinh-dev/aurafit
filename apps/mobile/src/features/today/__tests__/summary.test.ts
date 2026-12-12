import { rangeLabel } from '../format';
import { barBox, deficitCaption, deficitScale, planLineY, targetsOn, weekBudgetView, type DayFigures } from '../summary';

const TODAY = '2026-12-12';
const day = (d: string, intake: number | null, target = 1510): DayFigures => ({
  day: d,
  logged: intake !== null,
  intakeKcal: intake ?? 0,
  targetKcal: target,
  deficitKcal: intake === null ? null : intake - (target + 548),
  planDeficitKcal: -548,
});

// The week of the H1 board: T6 not logged, T4 a 10 km run (+300), T7 today, CN ahead.
const WEEK: DayFigures[] = [
  day('2026-12-07', 1850),
  day('2026-12-08', 2120),
  day('2026-12-09', 1900, 1810),
  day('2026-12-10', 1980),
  day('2026-12-11', null),
  day('2026-12-12', 1420),
  day('2026-12-13', null),
];

describe('weekBudgetView (FR-7)', () => {
  it('sums the targets that count and the intake so far; unlogged past days stay out', () => {
    const v = weekBudgetView(WEEK, TODAY)!;
    // 1510 × 5 (T2, T3, T5, T7, CN) + 1810 (T4).
    expect(v.budgetKcal).toBe(1510 * 5 + 1810);
    expect(v.usedKcal).toBe(1850 + 2120 + 1900 + 1980 + 1420);
    expect(v.leftKcal).toBe(v.budgetKcal - v.usedKcal);
  });

  it('averages only logged, closed days (BR-3, BR-4)', () => {
    const v = weekBudgetView(WEEK, TODAY)!;
    expect(v.closedLogged).toBe(4);
    expect(v.avgLoggedKcal).toBe(Math.round((1850 + 2120 + 1900 + 1980) / 4));
    // In target: T4 (1900 ≤ 1810? no) … only none of 1850/2120/1980 ≤ 1510 either.
    expect(v.inTarget).toBe(0);
  });

  it('colours the 7 segments by state', () => {
    expect(weekBudgetView(WEEK, TODAY)!.segments.map((s) => s.state)).toEqual([
      'logged',
      'logged',
      'logged',
      'logged',
      'unlogged',
      'today',
      'future',
    ]);
  });

  it('needs a target for every counted day', () => {
    const noTarget = WEEK.map((d) => ({ ...d, targetKcal: null }));
    expect(weekBudgetView(noTarget, TODAY)).toBeNull();
    expect(weekBudgetView(noTarget, TODAY, 1500)!.budgetKcal).toBe(1500 * 6);
  });
});

describe('deficitCaption (FR-8, BR-1b)', () => {
  it('today is provisional and compared with the plan (AC-5: −638 vs −550 ⇒ 88 deeper)', () => {
    expect(deficitCaption({ deficitKcal: -638, vsPlanKcal: -88, provisional: true })).toEqual({
      kind: 'deeper',
      kcal: 88,
      provisional: true,
    });
  });

  it('short of plan, on plan, surplus and unlogged', () => {
    expect(deficitCaption({ deficitKcal: -458, vsPlanKcal: 92, provisional: false })).toEqual({
      kind: 'short',
      kcal: 92,
      provisional: false,
    });
    expect(deficitCaption({ deficitKcal: -540, vsPlanKcal: 10, provisional: false }).kind).toBe('onPlan');
    expect(deficitCaption({ deficitKcal: 62, vsPlanKcal: 612, provisional: false }).kind).toBe('surplus');
    expect(deficitCaption({ deficitKcal: null, vsPlanKcal: null, provisional: false }).kind).toBe('none');
  });
});

describe('deficit bars geometry', () => {
  it('puts deficits below and surpluses above the zero axis', () => {
    const scale = deficitScale([-700, 62, null, -900], -550, 110);
    const down = barBox(-700, scale);
    const up = barBox(62, scale);
    expect(down.top).toBe(scale.axisY);
    expect(down.up).toBe(false);
    expect(up.up).toBe(true);
    expect(up.top + up.height).toBeCloseTo(scale.axisY);
    // Everything fits in the plot.
    expect(barBox(-900, scale).top + barBox(-900, scale).height).toBeLessThanOrEqual(110);
    expect(up.top).toBeGreaterThanOrEqual(0);
  });

  it('keeps room above the axis for the "chưa ghi" label and a minimum bar height', () => {
    const scale = deficitScale([-20], -500, 110);
    expect(scale.axisY).toBeGreaterThanOrEqual(24);
    expect(barBox(-20, scale).height).toBe(4);
  });

  it('draws the plan line at the plan deficit, on the axis when maintaining (AC-8)', () => {
    const scale = deficitScale([-300], -550, 110);
    expect(planLineY(-550, scale)).toBeCloseTo(scale.axisY + 550 * scale.pxPerKcal);
    expect(planLineY(0, scale)).toBe(scale.axisY);
    expect(planLineY(-550, scale)).toBeLessThanOrEqual(110);
  });
});

describe('targetsOn (BR-2)', () => {
  const history = [
    { effective_from: '2026-12-07', kcal: 1500 },
    { effective_from: '2026-11-30', kcal: 1600 },
  ];
  it('takes the newest row in force on that day', () => {
    expect(targetsOn(history, '2026-12-12')?.kcal).toBe(1500);
    expect(targetsOn(history, '2026-12-06')?.kcal).toBe(1600);
    expect(targetsOn(history, '2026-11-01')).toBeNull();
  });
});

describe('rangeLabel', () => {
  const dm = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
  it('shortens a range inside one month', () => {
    expect(rangeLabel('2026-12-07', '2026-12-13', dm)).toBe('7–13/12');
    expect(rangeLabel('2026-11-30', '2026-12-06', dm)).toBe('30/11 – 6/12');
    expect(rangeLabel('2026-12-07', '2026-12-07', dm)).toBe('7/12');
  });
});
