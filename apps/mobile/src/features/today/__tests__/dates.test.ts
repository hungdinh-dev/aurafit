import {
  canShiftMonth,
  canShiftWeek,
  clampRange,
  dayTitleKind,
  matchQuickFilter,
  monthGrid,
  quickRange,
  rangeAfterTap,
  resolveSelectedDay,
  shiftMonth,
  shiftWeek,
  weekStrip,
} from '../dates';

// Saturday 12/12/2026 – the day of the designs (H1–H5).
const TODAY = '2026-12-12';

describe('weekStrip (FR-1)', () => {
  it('shows Monday → Sunday of the selected week with today, selection and future flags', () => {
    const strip = weekStrip('2026-12-10', TODAY);
    expect(strip.map((d) => d.date)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(strip.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(strip.map((d) => d.dayOfMonth)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(strip.find((d) => d.isSelected)?.date).toBe('2026-12-10');
    expect(strip.find((d) => d.isToday)?.date).toBe(TODAY);
    expect(strip.filter((d) => d.isFuture).map((d) => d.date)).toEqual(['2026-12-13']);
  });

  it('marks days before the account start (BR-7)', () => {
    const strip = weekStrip(TODAY, TODAY, '2026-12-09');
    expect(strip.filter((d) => d.isBeforeStart).map((d) => d.date)).toEqual(['2026-12-07', '2026-12-08']);
  });

  it('works across a month boundary', () => {
    expect(weekStrip('2026-12-01', TODAY)[0]!.date).toBe('2026-11-30');
  });
});

describe('dayTitleKind (FR-3)', () => {
  it('names today, yesterday and the day before; older days use the weekday', () => {
    expect(dayTitleKind(TODAY, TODAY)).toBe('today');
    expect(dayTitleKind('2026-12-11', TODAY)).toBe('yesterday');
    expect(dayTitleKind('2026-12-10', TODAY)).toBe('dayBefore');
    expect(dayTitleKind('2026-12-09', TODAY)).toBe('weekday');
    expect(dayTitleKind('2026-11-02', TODAY)).toBe('weekday');
  });
});

describe('week arrows (FR-2)', () => {
  it('never moves past the current week', () => {
    expect(canShiftWeek(TODAY, 1, TODAY)).toBe(false);
    expect(shiftWeek(TODAY, 1, TODAY)).toBe(TODAY);
  });

  it('moves to the same weekday of the previous week', () => {
    expect(canShiftWeek('2026-12-10', -1, TODAY)).toBe(true);
    expect(shiftWeek('2026-12-10', -1, TODAY)).toBe('2026-12-03');
  });

  it('coming back to the current week stops at today', () => {
    // Sunday 6/12 + 7 = Sunday 13/12 (future) ⇒ today.
    expect(shiftWeek('2026-12-06', 1, TODAY)).toBe(TODAY);
    expect(shiftWeek('2026-12-01', 1, TODAY)).toBe('2026-12-08');
  });

  it('does not go to a week before the account start (BR-7)', () => {
    expect(canShiftWeek('2026-12-08', -1, TODAY, '2026-12-03')).toBe(true);
    expect(shiftWeek('2026-12-01', -1, TODAY, '2026-11-27')).toBe('2026-11-27');
    expect(canShiftWeek('2026-12-08', -1, TODAY, '2026-12-07')).toBe(false);
  });
});

describe('resolveSelectedDay', () => {
  it('defaults to today', () => {
    expect(resolveSelectedDay({ picked: null, pickedOn: null, today: TODAY })).toBe(TODAY);
  });

  it('keeps a day picked today', () => {
    expect(resolveSelectedDay({ picked: '2026-12-10', pickedOn: TODAY, today: TODAY })).toBe('2026-12-10');
  });

  it('falls back to today on a new day, for future days and before the account', () => {
    expect(resolveSelectedDay({ picked: '2026-12-10', pickedOn: '2026-12-11', today: TODAY })).toBe(TODAY);
    expect(resolveSelectedDay({ picked: '2026-12-13', pickedOn: TODAY, today: TODAY })).toBe(TODAY);
    expect(resolveSelectedDay({ picked: '2026-12-01', pickedOn: TODAY, today: TODAY, minDay: '2026-12-05' })).toBe(TODAY);
  });
});

describe('quick filters (FR-9)', () => {
  it('"7 ngày qua" on 12/12/2026 is 6/12 – 12/12 (AC-6)', () => {
    expect(quickRange('last7', TODAY)).toEqual({ from: '2026-12-06', to: TODAY });
  });

  it('single days, 30 days and this month', () => {
    expect(quickRange('today', TODAY)).toEqual({ from: TODAY, to: TODAY });
    expect(quickRange('yesterday', TODAY)).toEqual({ from: '2026-12-11', to: '2026-12-11' });
    expect(quickRange('dayBefore', TODAY)).toEqual({ from: '2026-12-10', to: '2026-12-10' });
    expect(quickRange('last30', TODAY)).toEqual({ from: '2026-11-13', to: TODAY });
    expect(quickRange('thisMonth', TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
  });

  it('starts no earlier than the account (BR-7)', () => {
    expect(quickRange('last30', TODAY, '2026-12-04')).toEqual({ from: '2026-12-04', to: TODAY });
  });

  it('matches a range back to its chip', () => {
    expect(matchQuickFilter({ from: '2026-12-06', to: TODAY }, TODAY)).toBe('last7');
    expect(matchQuickFilter({ from: '2026-12-11', to: '2026-12-11' }, TODAY)).toBe('yesterday');
    expect(matchQuickFilter({ from: '2026-12-02', to: '2026-12-05' }, TODAY)).toBe('custom');
  });

  it('clamps ranges to today', () => {
    expect(clampRange({ from: '2026-12-10', to: '2026-12-20' }, TODAY)).toEqual({ from: '2026-12-10', to: TODAY });
  });
});

describe('calendar', () => {
  it('pads December 2026 (starts on a Tuesday) to whole Monday-first weeks', () => {
    const cells = monthGrid('2026-12-12');
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });

  it('a second later tap closes a custom range; any other tap starts a new day', () => {
    const one = { from: '2026-12-03', to: '2026-12-03' };
    expect(rangeAfterTap(one, 'custom', '2026-12-08')).toEqual({ from: '2026-12-03', to: '2026-12-08' });
    expect(rangeAfterTap(one, 'custom', '2026-12-01')).toEqual({ from: '2026-12-01', to: '2026-12-01' });
    expect(rangeAfterTap(one, 'yesterday', '2026-12-08')).toEqual({ from: '2026-12-08', to: '2026-12-08' });
    expect(rangeAfterTap({ from: '2026-12-03', to: '2026-12-05' }, 'custom', '2026-12-09')).toEqual({
      from: '2026-12-09',
      to: '2026-12-09',
    });
  });

  it('month arrows stay between the account month and the current month', () => {
    expect(shiftMonth('2026-12-12', -1)).toBe('2026-11-01');
    expect(shiftMonth('2026-11-30', 1)).toBe('2026-12-01');
    expect(canShiftMonth('2026-12-12', 1, TODAY)).toBe(false);
    expect(canShiftMonth('2026-11-12', 1, TODAY)).toBe(true);
    expect(canShiftMonth('2026-12-12', -1, TODAY, '2026-11-20')).toBe(true);
    expect(canShiftMonth('2026-11-25', -1, TODAY, '2026-11-20')).toBe(false);
  });
});
