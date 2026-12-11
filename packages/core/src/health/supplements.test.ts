import {
  adherence,
  adherenceStreak,
  buildDoses,
  checklistCounts,
  dailyIngredients,
  dayChecklist,
  isScheduledOn,
  nextDue,
  normalizeWeekdays,
  parseDoses,
  parseIngredients,
  stockStatus,
  type SupplementLogRow,
  type SupplementRow,
} from './supplements';

const omega: SupplementRow = {
  id: 'o3',
  name: 'Omega-3',
  dose_amount: 1,
  dose_unit: 'capsule',
  doses: [
    { key: 'after_dinner', anchor: 'after_dinner', time: '19:30' },
    { key: 'after_breakfast', anchor: 'after_breakfast', time: '07:30' },
  ],
  ingredients: [
    { name: 'EPA', amount: 180, unit: 'mg' },
    { name: 'DHA', amount: 120, unit: 'mg' },
  ],
  weekdays: null,
  stock_count: 60,
  stock_set_at: '2026-12-01T00:00:00Z',
  created_at: '2026-12-01T01:00:00Z',
  archived_at: null,
};

const log = (date: string, key: string, status = 'taken', at = `${date}T12:00:00Z`): SupplementLogRow => ({
  supplement_id: 'o3',
  local_date: date,
  dose_key: key,
  status,
  taken_at: at,
});

describe('supplement schedule', () => {
  it('parses doses sorted by time, with unique keys', () => {
    expect(parseDoses(omega.doses).map((d) => d.key)).toEqual(['after_breakfast', 'after_dinner']);
    expect(buildDoses([{ anchor: 'after_lunch' }, { anchor: 'after_lunch', time: '13:00' }])).toEqual([
      { key: 'after_lunch', anchor: 'after_lunch', time: '12:30' },
      { key: 'after_lunch_2', anchor: 'after_lunch', time: '13:00' },
    ]);
    expect(parseDoses([{ anchor: 'nope' }, { anchor: 'bedtime', time: '25:00' }])).toEqual([
      { key: 'bedtime', anchor: 'bedtime', time: '22:00' },
    ]);
    expect(parseDoses('x')).toEqual([]);
  });

  it('ingredients per day', () => {
    expect(
      parseIngredients([
        { name: 'EPA', amount: 180, unit: 'mg' },
        { name: '', amount: 1, unit: 'mg' },
        { name: 'X', amount: 1, unit: 'kg' },
      ]),
    ).toHaveLength(1);
    expect(dailyIngredients(omega)).toEqual([
      { name: 'EPA', amount: 360, unit: 'mg' },
      { name: 'DHA', amount: 240, unit: 'mg' },
    ]);
  });

  it('scheduled days respect creation, archive and weekdays', () => {
    expect(isScheduledOn(omega, '2026-11-30')).toBe(false);
    expect(isScheduledOn(omega, '2026-12-01')).toBe(true);
    expect(isScheduledOn({ ...omega, archived_at: '2026-12-05T00:00:00Z' }, '2026-12-05')).toBe(false);
    // 2026-12-07 is a Monday.
    expect(isScheduledOn({ ...omega, weekdays: [1, 3, 5] }, '2026-12-07')).toBe(true);
    expect(isScheduledOn({ ...omega, weekdays: [1, 3, 5] }, '2026-12-08')).toBe(false);
    expect(normalizeWeekdays([5, 1, 1, 9])).toEqual([1, 5]);
    expect(normalizeWeekdays([1, 2, 3, 4, 5, 6, 7])).toBeNull();
  });

  it('day checklist and next due dose', () => {
    const items = dayChecklist([omega], [log('2026-12-03', 'after_breakfast')], '2026-12-03');
    expect(items.map((i) => [i.dose.key, i.status])).toEqual([
      ['after_breakfast', 'taken'],
      ['after_dinner', 'pending'],
    ]);
    expect(checklistCounts(items)).toEqual({ taken: 1, skipped: 0, pending: 1, total: 2 });
    expect(nextDue(items, 20 * 60)?.dose.key).toBe('after_dinner');
    expect(nextDue(items, 9 * 60)?.dose.key).toBe('after_dinner');
  });

  it('adherence counts only scheduled doses', () => {
    const logs = [
      log('2026-12-01', 'after_breakfast'),
      log('2026-12-01', 'after_dinner'),
      log('2026-12-02', 'after_breakfast'),
      log('2026-12-02', 'after_dinner', 'skipped'),
    ];
    expect(adherence([omega], logs, '2026-11-29', '2026-12-02')).toEqual({ scheduled: 4, taken: 3, skipped: 1, rate: 0.75 });
    expect(adherence([omega], logs, '2026-12-03', '2026-12-02').rate).toBeNull();
  });

  it('streak of fully taken days', () => {
    const logs = [
      log('2026-12-01', 'after_breakfast'),
      log('2026-12-01', 'after_dinner'),
      log('2026-12-02', 'after_breakfast'),
      log('2026-12-02', 'after_dinner'),
      log('2026-12-03', 'after_breakfast'),
    ];
    // Today (12-03) not complete yet → counts up to yesterday.
    expect(adherenceStreak([omega], logs, '2026-12-03')).toBe(2);
    expect(adherenceStreak([omega], [...logs, log('2026-12-03', 'after_dinner')], '2026-12-03')).toBe(3);
  });

  it('stock left and days left', () => {
    const logs = [
      log('2026-11-30', 'after_breakfast', 'taken', '2026-11-30T01:00:00Z'),
      log('2026-12-01', 'after_breakfast'),
      log('2026-12-01', 'after_dinner'),
      log('2026-12-02', 'after_breakfast', 'skipped'),
    ];
    expect(stockStatus(omega, logs)).toEqual({ left: 58, daysLeft: 29, low: false });
    expect(stockStatus({ ...omega, stock_count: 10 }, logs)).toEqual({ left: 8, daysLeft: 4, low: true });
    expect(stockStatus({ ...omega, stock_count: null }, logs)).toEqual({ left: null, daysLeft: null, low: false });
  });
});
