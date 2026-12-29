import { buildBars, heatLevel, heatmapWeeks, loggedCount, thisWeekPoints, weeklyReview } from '../chart';

describe('buildBars', () => {
  it('averages non-empty values and flags bars > 10 % over target', () => {
    const chart = buildBars(
      [
        { key: 'a', label: '1', value: 2000 },
        { key: 'b', label: '2', value: null },
        { key: 'c', label: '3', value: 2500 },
      ],
      2150
    );
    expect(chart.avg).toBe(2250);
    expect(chart.bars[1]!.ratio).toBe(0);
    expect(chart.bars[2]!.over).toBe(true);
    expect(chart.bars[0]!.over).toBe(false);
    expect(chart.targetRatio).toBeGreaterThan(0);
    expect(chart.targetRatio).toBeLessThan(1);
  });

  it('draws a live bar without averaging it', () => {
    const chart = buildBars([
      { key: 'a', label: '1', value: 2000 },
      { key: 'b', label: '2', value: 500, live: true },
    ]);
    expect(chart.avg).toBe(2000);
    expect(chart.bars[1]!.live).toBe(true);
    expect(chart.bars[1]!.ratio).toBeGreaterThan(0);
  });

  it('handles an empty series', () => {
    const chart = buildBars([]);
    expect(chart.avg).toBeNull();
    expect(chart.targetRatio).toBeNull();
  });
});

describe('this week', () => {
  const points = [
    { key: '2026-11-08', value: 1900 }, // Sunday of last week
    { key: '2026-11-09', value: 2000 },
    { key: '2026-11-10', value: 0 },
    { key: '2026-11-12', value: 2100 },
  ];

  it('gives Monday to Sunday, empty where nothing is closed yet', () => {
    const week = thisWeekPoints(points, '2026-11-12');
    expect(week.map((p) => p.key)).toEqual([
      '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15',
    ]);
    expect(week.map((p) => p.value)).toEqual([2000, 0, null, 2100, null, null, null]);
  });

  it('counts only days with something logged', () => {
    expect(loggedCount(thisWeekPoints(points, '2026-11-12'))).toBe(2);
    expect(loggedCount([])).toBe(0);
  });
});

describe('heatmap', () => {
  it('maps scores to 5 steps', () => {
    expect([null, 0, 40, 65, 80, 95].map(heatLevel)).toEqual([0, 0, 1, 2, 3, 4]);
  });

  it('builds Monday-first weeks ending with the current week; future days are empty', () => {
    const weeks = heatmapWeeks([{ localDate: '2026-11-12', total: 92, result: 'pass' }], '2026-11-13', 3);
    expect(weeks).toHaveLength(3);
    const last = weeks[2]!;
    expect(last[0]!.date).toBe('2026-11-09');
    expect(last[3]).toMatchObject({ date: '2026-11-12', score: 92, level: 4, incomplete: false });
    expect(last[6]!.score).toBeNull();
  });

  it('gives a day without enough data no score', () => {
    const last = heatmapWeeks([{ localDate: '2026-11-12', total: 0, result: 'incomplete' }], '2026-11-13', 1)[0]!;
    expect(last[3]).toEqual({ date: '2026-11-12', score: null, level: 0, incomplete: true });
    expect(last[2]).toMatchObject({ score: null, incomplete: false }); // not closed
  });
});

describe('weeklyReview', () => {
  it('summarises the scored days of a week', () => {
    const review = weeklyReview(
      [
        { localDate: '2026-11-09', total: 70, result: 'pass' },
        { localDate: '2026-11-10', total: 96, result: 'excellent' },
        { localDate: '2026-11-11', total: 40, result: 'fail' },
        { localDate: '2026-11-02', total: 10, result: 'fail' },
      ],
      '2026-11-09'
    );
    expect(review).toMatchObject({ avg: 69, passed: 2, days: 3 });
    expect(review?.best.localDate).toBe('2026-11-10');
  });

  it('leaves days without enough data out: neither passed, nor failed, nor averaged', () => {
    const rows = [
      { localDate: '2026-11-09', total: 70, result: 'pass' },
      { localDate: '2026-11-10', total: 0, result: 'incomplete' },
      { localDate: '2026-11-11', total: 40, result: 'fail' },
    ] as const;
    expect(weeklyReview(rows, '2026-11-09')).toMatchObject({ avg: 55, passed: 1, days: 2, incomplete: 1 });
    expect(weeklyReview(rows.slice(1, 2), '2026-11-09')).toBeNull();
  });

  it('returns null for an empty week', () => {
    expect(weeklyReview([], '2026-11-09')).toBeNull();
  });
});
