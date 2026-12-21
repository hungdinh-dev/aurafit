import { blockFrame, clockToMin, gmtLabel, gridHours, minToClock, shiftAnchor, viewDates, viewStart } from '../calendar/timeGrid';

describe('Lịch giờ grid (WRK-34 L1e)', () => {
  it('reads and writes Postgres times', () => {
    expect(clockToMin('18:30:00')).toBe(1110);
    expect(clockToMin('06:05')).toBe(365);
    expect(clockToMin(null)).toBeNull();
    expect(clockToMin('25:00')).toBeNull();
    expect(minToClock(1110)).toBe('18:30:00');
    expect(minToClock(5)).toBe('00:05:00');
  });

  it('shows 1 / 3 days from the anchor and a week from Monday', () => {
    expect(viewDates('2026-12-21', 1)).toEqual(['2026-12-21']);
    expect(viewDates('2026-12-23', 3)).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
    expect(viewStart('2026-12-23', 7)).toBe('2026-12-21');
    expect(viewDates('2026-12-23', 7)).toHaveLength(7);
    expect(shiftAnchor('2026-12-23', 3, 1)).toBe('2026-12-26');
    expect(shiftAnchor('2026-12-23', 7, -1)).toBe('2026-12-14');
  });

  it('spans 06:00–22:00, widened to hold every session', () => {
    expect(gridHours([])).toEqual({ from: 6, to: 22 });
    expect(gridHours([{ startMin: 18 * 60, minutes: 55 }])).toEqual({ from: 6, to: 22 });
    expect(gridHours([{ startMin: 5 * 60 + 30, minutes: 45 }])).toEqual({ from: 5, to: 22 });
    expect(gridHours([{ startMin: 22 * 60, minutes: 70 }])).toEqual({ from: 6, to: 24 });
    expect(gridHours([{ startMin: 23 * 60 + 30, minutes: 90 }])).toEqual({ from: 6, to: 24 });
  });

  it('places a block by its start and length', () => {
    expect(blockFrame({ startMin: 18 * 60, minutes: 55 }, 14, 60)).toEqual({ top: 240, height: 55 });
    // Short sessions still get room for their name; past midnight is cut.
    expect(blockFrame({ startMin: 18 * 60, minutes: 10 }, 14, 60).height).toBe(30);
    expect(blockFrame({ startMin: 23 * 60 + 30, minutes: 90 }, 6, 60)).toEqual({ top: 1050, height: 30 });
  });

  it('labels the time zone', () => {
    expect(gmtLabel(420)).toBe('GMT+7');
    expect(gmtLabel(-210)).toBe('GMT-3:30');
    expect(gmtLabel(0)).toBe('GMT+0');
  });
});
