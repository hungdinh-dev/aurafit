import { usualStartMinutes } from './usualStart';

describe('usualStartMinutes (WRK-37)', () => {
  it('has no usual time without workouts', () => {
    expect(usualStartMinutes([])).toBeNull();
    expect(usualStartMinutes([Number.NaN, -5, 1500])).toBeNull();
  });

  it('takes the median, rounded to 5 minutes', () => {
    expect(usualStartMinutes([1083])).toBe(1085);
    expect(usualStartMinutes([1080, 1100])).toBe(1090);
    // One workout after midnight does not pull the evening time away.
    expect(usualStartMinutes([1181, 1080, 94, 1307, 1208, 1200, 1094])).toBe(1180);
  });

  it('follows the latest eight workouts only', () => {
    const mornings = Array.from({ length: 10 }, () => 390);
    const evenings = Array.from({ length: 8 }, () => 1110);
    expect(usualStartMinutes([...mornings, ...evenings])).toBe(1110);
  });

  it('stays inside the day', () => {
    expect(usualStartMinutes([1439])).toBe(1435);
  });
});
