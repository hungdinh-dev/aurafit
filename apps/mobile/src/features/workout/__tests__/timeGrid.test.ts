import { clockToMin, minToClock } from '../calendar/timeGrid';

describe('start times of planned sessions (WRK-34)', () => {
  it('reads and writes Postgres times', () => {
    expect(clockToMin('18:30:00')).toBe(1110);
    expect(clockToMin('06:05')).toBe(365);
    expect(clockToMin(null)).toBeNull();
    expect(clockToMin('25:00')).toBeNull();
    expect(minToClock(1110)).toBe('18:30:00');
    expect(minToClock(5)).toBe('00:05:00');
  });
});
