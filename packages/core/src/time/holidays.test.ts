import { isValidLocalDate, isoWeekday } from './dates';
import { HOLIDAYS, holidayLength, holidayOn, holidaysIn, holidayTomorrow } from './holidays';

describe('HOLIDAYS', () => {
  it('has valid dates, in order and without overlap', () => {
    HOLIDAYS.forEach((h, i) => {
      expect(isValidLocalDate(h.from) && isValidLocalDate(h.to) && h.from <= h.to).toBe(true);
      if (i > 0) expect(h.from > HOLIDAYS[i - 1]!.to).toBe(true);
    });
  });

  it('matches the official break of 2027: Tết Thursday 4/2 to Wednesday 10/2, seven days', () => {
    const tet = holidayOn('2027-02-06')!;
    expect(tet).toEqual({ code: 'tet', from: '2027-02-04', to: '2027-02-10' });
    expect([isoWeekday(tet.from), isoWeekday(tet.to), holidayLength(tet)]).toEqual([4, 3, 7]);
  });
});

describe('looking holidays up', () => {
  it('by day, on both edges', () => {
    expect(holidayOn('2027-02-03')).toBeNull();
    expect(holidayOn('2027-02-04')?.code).toBe('tet');
    expect(holidayOn('2027-02-10')?.code).toBe('tet');
    expect(holidayOn('2027-02-11')).toBeNull();
  });

  it('by range, also when only a part is inside', () => {
    expect(holidaysIn('2027-02-08', '2027-02-14').map((h) => h.code)).toEqual(['tet']);
    expect(holidaysIn('2027-04-01', '2027-04-30').map((h) => h.code)).toEqual(['hung_kings', 'victory_labour']);
    expect(holidaysIn('2027-02-11', '2027-04-15')).toEqual([]);
  });

  it('by the evening before, only for the first day', () => {
    expect(holidayTomorrow('2027-02-03')?.code).toBe('tet');
    expect(holidayTomorrow('2027-02-04')).toBeNull();
    expect(holidayTomorrow('2027-04-15')?.code).toBe('hung_kings');
  });
});
