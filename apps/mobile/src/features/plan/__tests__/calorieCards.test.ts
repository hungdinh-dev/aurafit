import { health, time } from '@aurafit/core';

import { lackBars, lacksData, offerWhy, sureness, windowCounts, type WindowInput } from '../calorieCards';
import type { ReviewView } from '../tdeeReview';

const TODAY = '2026-12-29';
const back = (n: number) => time.addDays(TODAY, -n);

describe('offerWhy', () => {
  const lose = { goal: 'lose_fat', plannedKg: 0.35 } as const;
  const gain = { goal: 'gain_muscle', plannedKg: 0.25 } as const;
  const keep = { goal: 'maintain', plannedKg: 0 } as const;

  it('explains the change by the scale when both point the same way', () => {
    expect(offerWhy({ ...lose, direction: 'higher', observedKg: -0.44, pace: 'ahead' })).toEqual({ key: 'loseFaster', rateKg: 0.44, planKg: 0.35 });
    expect(offerWhy({ ...lose, direction: 'lower', observedKg: -0.1, pace: 'behind' })).toEqual({ key: 'loseSlower', rateKg: 0.1, planKg: 0.35 });
    expect(offerWhy({ ...gain, direction: 'higher', observedKg: 0.1, pace: 'behindGain' })).toEqual({ key: 'gainSlower', rateKg: 0.1, planKg: 0.25 });
    expect(offerWhy({ ...gain, direction: 'lower', observedKg: 0.5, pace: 'aheadGain' })).toEqual({ key: 'gainFaster', rateKg: 0.5, planKg: 0.25 });
    expect(offerWhy({ ...keep, direction: 'higher', observedKg: -0.2, pace: 'keepDown' })).toEqual({ key: 'keepDown', rateKg: 0.2 });
    expect(offerWhy({ ...keep, direction: 'lower', observedKg: 0.2, pace: 'keepUp' })).toEqual({ key: 'keepUp', rateKg: 0.2 });
  });

  it('leaves it to the measured burn when the scale says something else', () => {
    // Eating more is suggested although the loss is slower than planned (they ate over the target).
    expect(offerWhy({ ...lose, direction: 'higher', observedKg: -0.1, pace: 'behind' })).toBeNull();
    expect(offerWhy({ ...lose, direction: 'lower', observedKg: -0.6, pace: 'ahead' })).toBeNull();
    expect(offerWhy({ ...lose, direction: 'lower', observedKg: 0.3, pace: 'upWeek' })).toBeNull();
    expect(offerWhy({ ...gain, direction: 'higher', observedKg: 0.5, pace: 'aheadGain' })).toBeNull();
    expect(offerWhy({ ...gain, direction: 'higher', observedKg: -0.2, pace: 'awayDown' })).toBeNull();
    expect(offerWhy({ ...keep, direction: 'higher', observedKg: 0.2, pace: 'keepUp' })).toBeNull();
  });

  it('never argues against the sentence at the top of the page', () => {
    const slower = { ...lose, direction: 'lower', observedKg: -0.28 } as const;
    expect(offerWhy({ ...slower, pace: 'onPlanAbove' })?.key).toBe('loseSlower');
    for (const pace of ['onPlan', 'onPlanBelow', 'steady', 'reached'] as const) expect(offerWhy({ ...slower, pace })).toBeNull();
    expect(offerWhy({ ...slower, pace: null })).toBeNull();
  });

  it('needs a rate that can be told apart from the plan', () => {
    expect(offerWhy({ ...lose, direction: 'higher', observedKg: null, pace: 'ahead' })).toBeNull();
    expect(offerWhy({ ...lose, direction: 'higher', observedKg: -0.37, pace: 'ahead' })).toBeNull();
    expect(offerWhy({ ...keep, direction: 'higher', observedKg: -0.02, pace: 'keepFlat' })).toBeNull();
  });
});

describe('sureness', () => {
  it('follows the spread of the measurement', () => {
    expect([58, 100, 101, null].map(sureness)).toEqual(['sure', 'sure', 'fair', 'fair']);
  });
});

describe('lacksData', () => {
  const note = (key: string): ReviewView => ({ kind: 'note', date: TODAY, note: { key, weighIns: 2, loggedDays: 7, learningDays: null } as never });

  it('is about missing data only, not about any review without a change', () => {
    expect(lacksData(note('not_enough_data'), 20)).toBe(true);
    expect(lacksData(note('within_margin'), 20)).toBe(false);
    expect(lacksData(note('declined'), 20)).toBe(false);
  });

  it('waits a week before it misses the first review', () => {
    expect(lacksData({ kind: 'none' }, 6)).toBe(false);
    expect(lacksData({ kind: 'none' }, 7)).toBe(true);
  });
});

describe('what is still missing', () => {
  const day = (n: number, kcal: number | null, weightKg: number | null = null) => ({ date: back(n), kcal, weightKg });
  const input = (over: Partial<WindowInput>): WindowInput => ({ facts: [], marks: {}, today: TODAY, bmrKcal: 1600, targetKcal: 1850, ...over });

  it('counts two weeks, today included, by the rules of the review', () => {
    const facts = [
      day(20, 1900, 70), // too old
      day(14, 1900, 70), // one day too old
      day(13, 1900, 70),
      day(3, 500), // clearly not everything
      day(2, 1850, 69.8),
      day(1, null),
      day(0, 1200),
    ];
    expect(windowCounts(input({ facts }))).toEqual({ weighIns: 2, loggedDays: 3 });
  });

  it('believes the answer of the user about a day', () => {
    const facts = [day(3, 500), day(2, 1850), day(1, 1900)];
    const marks = { [back(3)]: 'complete', [back(2)]: 'skip' } as const;
    expect(windowCounts(input({ facts, marks }))).toEqual({ weighIns: 0, loggedDays: 2 });
  });

  it('drops a bar as soon as it is full', () => {
    expect(lackBars({ weighIns: 2, loggedDays: 7 })).toEqual([
      { key: 'weighIns', have: 2, need: health.MIN_WEIGH_INS },
      { key: 'loggedDays', have: 7, need: health.MIN_LOGGED_DAYS },
    ]);
    expect(lackBars({ weighIns: health.MIN_WEIGH_INS, loggedDays: 7 }).map((b) => b.key)).toEqual(['loggedDays']);
    expect(lackBars({ weighIns: 9, loggedDays: health.MIN_LOGGED_DAYS })).toEqual([]);
  });
});
