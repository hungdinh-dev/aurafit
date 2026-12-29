import { cardWhen, dayName, listWhen } from '../when';

const TODAY = '2026-12-29';

it('names the days around today', () => {
  expect(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map((d) => dayName(d, TODAY))).toEqual([
    'other',
    'yesterday',
    'today',
    'tomorrow',
    'other',
  ]);
  expect(dayName('2027-01-01', '2026-12-31')).toBe('tomorrow');
});

describe('cardWhen', () => {
  it('says the day of a late note, the time of today, and both for later', () => {
    expect(cardWhen({ date: '2026-12-28', timeMin: 540 }, TODAY)).toEqual({ timeMin: null, date: '2026-12-28' });
    expect(cardWhen({ date: TODAY, timeMin: 1050 }, TODAY)).toEqual({ timeMin: 1050, date: null });
    expect(cardWhen({ date: TODAY, timeMin: null }, TODAY)).toEqual({ timeMin: null, date: TODAY });
    expect(cardWhen({ date: '2026-12-30', timeMin: 480 }, TODAY)).toEqual({ timeMin: 480, date: '2026-12-30' });
    expect(cardWhen({ date: '2026-12-30', timeMin: null }, TODAY)).toEqual({ timeMin: null, date: '2026-12-30' });
  });

  it('says midnight', () => {
    expect(cardWhen({ date: TODAY, timeMin: 0 }, TODAY)).toEqual({ timeMin: 0, date: null });
  });

  it('says nothing without a day', () => {
    expect(cardWhen({ date: null, timeMin: null }, TODAY)).toEqual({ timeMin: null, date: null });
  });
});

describe('listWhen', () => {
  it('leaves the day out only under "today"', () => {
    const note = { date: TODAY, timeMin: 480 };
    expect(listWhen(note, 'today')).toEqual({ timeMin: 480, date: null });
    // Late since an hour ago: it stands under "overdue", which does not say the day.
    expect(listWhen(note, 'overdue')).toEqual({ timeMin: 480, date: TODAY });
    expect(listWhen({ date: '2027-01-04', timeMin: 870 }, 'upcoming')).toEqual({ timeMin: 870, date: '2027-01-04' });
    expect(listWhen(note, 'done')).toEqual({ timeMin: 480, date: TODAY });
  });
});
