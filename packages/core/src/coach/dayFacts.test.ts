import { computeDailyScore } from './dailyScore';
import { dayScoreData, isWeighInDue, usualWakeMin, type DayFacts } from './dayFacts';

const facts = (over: Partial<DayFacts> = {}): DayFacts => ({
  mealsLogged: 3,
  kcalIn: 2000,
  proteinG: 140,
  sugarG: 30,
  target: { kcal: 2000, proteinG: 140, sugarG: 50 },
  kcalFloor: 1500,
  sleepMin: 450,
  sleepTargetMin: 420,
  waterMl: 2500,
  waterTargetMl: 2500,
  workouts: { scheduled: 0, completed: 0 },
  tasks: { scheduled: 0, completed: 0 },
  weighInDue: false,
  weighed: false,
  ...over,
});
const score = (over: Partial<DayFacts>) => computeDailyScore({ ...dayScoreData(facts(over)), strictness: 'standard', freeDay: 'none' });

describe('dayScoreData (COA-01)', () => {
  it('scores a full day', () => {
    expect(score({})).toMatchObject({ total: 100, missing: [], coveragePct: 100 });
  });

  it('no meal, no plan, no night, no glass of water = not logged', () => {
    expect(dayScoreData(facts({ mealsLogged: 0, kcalIn: 0 })).nutrition).toBeNull();
    expect(dayScoreData(facts({ target: null })).nutrition).toBeNull();
    expect(dayScoreData(facts({ sleepMin: null })).sleep).toBeNull();
    expect(dayScoreData(facts({ waterMl: 0 })).water).toBeNull();
    expect(dayScoreData(facts({ waterTargetMl: null })).water).toBeNull();
    expect(score({ sleepMin: null, waterMl: 0 })).toMatchObject({ total: 100, missing: ['sleep', 'water'] });
    expect(score({ mealsLogged: 0, kcalIn: 0 }).result).toBe('incomplete');
  });

  it('one meal is not a full day', () => {
    expect(dayScoreData(facts({ mealsLogged: 1 })).nutrition?.loggedFullDay).toBe(false);
    expect(dayScoreData(facts({ mealsLogged: 2 })).nutrition?.loggedFullDay).toBe(true);
  });
});

describe('usualWakeMin', () => {
  it('averages the last seven nights', () => {
    expect(usualWakeMin([])).toBeNull();
    expect(usualWakeMin([390, 400, 410])).toBe(400);
    expect(usualWakeMin([400, 400, 400, 400, 400, 400, 400, 900])).toBe(400);
  });
});

describe('isWeighInDue', () => {
  it('is due after two closed days without a weight', () => {
    expect(isWeighInDue([{ weightKg: null }, { weightKg: null }])).toBe(true);
    expect(isWeighInDue([{ weightKg: null }, { weightKg: 70 }])).toBe(false);
    expect(isWeighInDue([{ weightKg: null }, null])).toBe(false);
    expect(isWeighInDue([null, null])).toBe(false);
  });
});
