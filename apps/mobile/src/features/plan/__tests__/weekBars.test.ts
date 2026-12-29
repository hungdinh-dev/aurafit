import { coach } from '@aurafit/core';

import { weekBars } from '../weekBars';

const bars = (start: string, today: string) => weekBars(coach.planWeekOf(start, today), today);

describe('weekBars', () => {
  it('fills the weeks behind and the days of the current one', () => {
    // Tuesday of week 4.
    const [settle, rhythm, keep] = bars('2026-12-07', '2026-12-29');
    expect(settle).toEqual({ stage: 1, fill: [1, 1] });
    expect(rhythm).toEqual({ stage: 2, fill: [1, 2 / 7, 0, 0] });
    expect(keep).toEqual({ stage: 3, fill: [0, 0, 0, 0, 0, 0] });
  });

  it('is full on the Sunday of the last week and starts over in the next round', () => {
    expect(bars('2026-12-07', '2027-02-28').flatMap((b) => b.fill)).toEqual(Array(12).fill(1));
    expect(bars('2026-12-07', '2027-03-01').flatMap((b) => b.fill).filter(Boolean)).toEqual([1 / 7]);
  });

  it('is empty while a plan from the weekend waits for its first Monday', () => {
    expect(bars('2026-12-11', '2026-12-13').flatMap((b) => b.fill).filter(Boolean)).toEqual([]);
    expect(bars('2026-12-11', '2026-12-14')[0]!.fill[0]).toBeCloseTo(1 / 7);
  });
});
