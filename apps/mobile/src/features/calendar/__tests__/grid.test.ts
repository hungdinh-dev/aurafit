import {
  anchorForSpan,
  blockFrame,
  gmtLabel,
  gridHours,
  isInView,
  loadFrom,
  openAtMinute,
  parseSpan,
  shiftAnchor,
  viewDates,
  viewStart,
  withLanes,
} from '../grid';

describe('calendar views (WRK-34, NOT-03)', () => {
  it('shows 1 / 3 days from the anchor and a week from Monday', () => {
    expect(viewDates('2026-12-21', 1)).toEqual(['2026-12-21']);
    expect(viewDates('2026-12-23', 3)).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
    expect(viewStart('2026-12-23', 7)).toBe('2026-12-21');
    expect(viewDates('2026-12-23', 7)).toHaveLength(7);
    expect(shiftAnchor('2026-12-23', 3, 1)).toBe('2026-12-26');
    expect(shiftAnchor('2026-12-23', 7, -1)).toBe('2026-12-14');
  });

  it('covers whole weeks and pages by month', () => {
    const dates = viewDates('2026-12-22', 'month');
    expect(dates[0]).toBe('2026-11-30');
    expect(dates.length % 7).toBe(0);
    expect(dates).toContain('2026-12-31');
    expect(viewStart('2026-12-22', 'month')).toBe('2026-12-01');
    expect(shiftAnchor('2026-12-31', 'month', 1)).toBe('2027-01-01');
  });

  it('keeps the saved span and falls back to 3 days', () => {
    expect(parseSpan('7')).toBe(7);
    expect(parseSpan('month')).toBe('month');
    expect(parseSpan(null)).toBe(3);
    expect(parseSpan('14')).toBe(3);
  });

  it('keeps today on screen when the span changes', () => {
    const today = '2026-12-29';
    // The week from Monday 28/12 holds today: 3 days start today, not on Monday.
    expect(anchorForSpan('2026-12-28', 7, today)).toBe(today);
    expect(anchorForSpan('2026-12-01', 'month', today)).toBe(today);
    // January shows 28–31/12 too, but the month on screen is January.
    expect(isInView(today, '2027-01-01', 'month')).toBe(false);
    expect(anchorForSpan('2027-01-20', 'month', today)).toBe('2027-01-01');
    expect(anchorForSpan('2027-01-06', 7, today)).toBe('2027-01-04');
  });
});

describe('days to load (NOT-03)', () => {
  const today = '2026-12-29';

  it('stays the same for nearby days and goes back in steps of 60 days', () => {
    expect(loadFrom(viewDates(today, 3), today)).toBe('2026-10-30');
    expect(loadFrom(viewDates('2026-11-16', 7), today)).toBe('2026-10-30');
    expect(loadFrom(viewDates('2027-03-01', 'month'), today)).toBe('2026-10-30');
    expect(loadFrom(['2026-10-30'], today)).toBe('2026-10-30');
    expect(loadFrom(['2026-10-29'], today)).toBe('2026-08-31');
  });
});

describe('hour grid (WRK-34, NOT-03)', () => {
  it('spans 06:00–22:00, widened to hold every block', () => {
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

  it('keeps a block just before midnight high enough for its text', () => {
    expect(blockFrame({ startMin: 23 * 60 + 50, minutes: 30 }, 6, 60)).toEqual({ top: 1050, height: 30 });
  });

  it('labels the time zone', () => {
    expect(gmtLabel(420)).toBe('GMT+7');
    expect(gmtLabel(-210)).toBe('GMT-3:30');
    expect(gmtLabel(0)).toBe('GMT+0');
  });
});

describe('blocks at the same time (WRK-37)', () => {
  const at = (id: string, startMin: number, minutes: number) => ({ id, startMin, minutes });

  it('puts overlapping blocks side by side and later ones back at full width', () => {
    const blocks = [at('later', 21 * 60, 60), at('walk', 18 * 60 + 30, 30), at('gym', 18 * 60, 60)];
    expect(withLanes(blocks).map((b) => [b.id, b.lane, b.lanes])).toEqual([
      ['gym', 0, 2],
      ['walk', 1, 2],
      ['later', 0, 1],
    ]);
  });

  it('counts a short block as half an hour, the height it is drawn at', () => {
    expect(withLanes([at('a', 600, 5), at('b', 620, 5)]).map((b) => b.lanes)).toEqual([2, 2]);
    expect(withLanes([at('a', 600, 5), at('b', 630, 5)]).map((b) => b.lanes)).toEqual([1, 1]);
    // Both are drawn at 23:30, the last half hour of the day.
    expect(withLanes([at('a', 1430, 0), at('b', 1435, 0)]).map((b) => b.lanes)).toEqual([2, 2]);
  });
});

describe('hour on top when the grid opens (NOT-03)', () => {
  const today = '2026-12-29';
  const at = (hour: number, isVisible = true) => ({ today, nowMin: hour * 60, isVisible });
  const block = (date: string, hour: number, minutes = 60) => ({ date, startMin: hour * 60, minutes });

  it('shows now and what comes next today', () => {
    expect(openAtMinute([block(today, 18)], at(16))).toBe(15 * 60);
    expect(openAtMinute([], at(16))).toBe(15 * 60);
  });

  it('shows what comes next when it is too far from now to show both', () => {
    expect(openAtMinute([block(today, 18)], at(8))).toBe(17 * 60);
  });

  it('starts at a session that is running, and skips what is over', () => {
    expect(openAtMinute([block(today, 15, 90)], at(16))).toBe(14 * 60);
    expect(openAtMinute([block(today, 7)], at(16))).toBe(15 * 60);
    // Tomorrow's early session does not hide the rest of today.
    expect(openAtMinute([block('2026-12-30', 6)], at(16))).toBe(15 * 60);
  });

  it('starts at the first block of other days, else in the morning', () => {
    expect(openAtMinute([block('2027-01-05', 18), block('2027-01-06', 7)], at(16, false))).toBe(6 * 60 + 30);
    expect(openAtMinute([], at(16, false))).toBe(8 * 60);
    expect(openAtMinute([block('2027-01-05', 0)], at(16, false))).toBe(0);
  });
});
