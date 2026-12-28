import { dateXs, gridTicks, labelIndexes, nearestIndex } from '../trendChart';

describe('gridTicks', () => {
  it('uses round steps that enclose the values', () => {
    expect(gridTicks([55, 60, 85])).toEqual([50, 60, 70, 80, 90]);
    expect(gridTicks([10, 12.5])).toEqual([10, 11, 12, 13]);
    expect(gridTicks([825, 6364], 100)).toEqual([0, 2000, 4000, 6000, 8000]);
  });
  it('puts a flat line between two gridlines', () => {
    expect(gridTicks([60, 60])).toEqual([59, 60, 61]);
    expect(gridTicks([60], 5)).toEqual([55, 60, 65]);
    expect(gridTicks([])).toEqual([]);
  });
});

describe('dateXs', () => {
  it('spaces points by real days', () => {
    expect(dateXs(['2026-12-01', '2026-12-02', '2026-12-11'], 0, 100)).toEqual([0, 10, 100]);
  });
  it('centres a single day', () => {
    expect(dateXs(['2026-12-01'], 20, 100)).toEqual([60]);
    expect(dateXs([], 0, 100)).toEqual([]);
  });
});

describe('nearestIndex and labelIndexes', () => {
  it('finds the closest point', () => {
    expect(nearestIndex([0, 40, 100], 65)).toBe(1);
    expect(nearestIndex([], 5)).toBe(-1);
  });
  it('labels the ends and what fits between, never overlapping', () => {
    expect(labelIndexes([0, 100, 200, 300], 60)).toEqual([0, 1, 2, 3]);
    expect(labelIndexes([0, 5, 10, 300], 60)).toEqual([0, 3]);
    expect(labelIndexes([0, 30], 60)).toEqual([1]);
    expect(labelIndexes([50], 60)).toEqual([0]);
  });
});
