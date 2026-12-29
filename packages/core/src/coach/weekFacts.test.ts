import { emptyFact, fullFact } from './testData';
import { checkedIn, proteinDone } from './weekFacts';

const DATE = '2026-12-29';

describe('checkedIn (HLT-02, HLT-04)', () => {
  it('one of weight, sleep and feeling is enough', () => {
    expect(checkedIn(emptyFact(DATE))).toBe(false);
    for (const answer of [{ weightKg: 70 }, { sleepMin: 0 }, { feeling: 3 }]) expect(checkedIn(emptyFact(DATE, answer))).toBe(true);
  });

  it('food, water and workouts are no check-in', () => {
    expect(checkedIn(fullFact(DATE, { weightKg: null, sleepMin: null, feeling: null }))).toBe(false);
  });
});

describe('proteinDone (PRG-07)', () => {
  it('90 % of the target, as in the daily score', () => {
    expect(proteinDone({ proteinG: 90, proteinTargetG: 100 })).toBe(true);
    expect(proteinDone({ proteinG: 89.9, proteinTargetG: 100 })).toBe(false);
  });

  it('without a target nothing can be enough', () => {
    expect(proteinDone({ proteinG: 200, proteinTargetG: null })).toBe(false);
    expect(proteinDone({ proteinG: 0, proteinTargetG: 0 })).toBe(false);
  });
});
