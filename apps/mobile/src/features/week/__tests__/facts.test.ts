import { coach, health } from '@aurafit/core';

import { bedtimesOf, buildWeekFacts, factsBetween, type FactSources, type SampleFactRow } from '../facts';

const DAY = '2026-12-28';

const sample = (over: Partial<SampleFactRow>): SampleFactRow => ({
  local_date: DAY,
  type: 'water',
  value: 250,
  start_at: `${DAY}T01:00:00Z`,
  source: 'manual',
  created_at: `${DAY}T01:00:00Z`,
  metadata: {},
  ...over,
});

const meal = (meal_slot: string, items: [kcal: number | null, protein: number | null, fiber: number | null][], local_date = DAY) => ({
  local_date,
  meal_slot,
  meal_items: items.map(([kcal, protein_g, fiber_g]) => ({ kcal, protein_g, fiber_g })),
});

const sources = (over: Partial<FactSources> = {}): FactSources => ({
  meals: [],
  samples: [],
  weighIns: [],
  workouts: [],
  targets: [],
  isTrainingDay: () => false,
  timeZone: 'Asia/Ho_Chi_Minh',
  ...over,
});

const only = (over: Partial<FactSources>): coach.WeekFact => buildWeekFacts(DAY, DAY, sources(over))[0]!;

describe('buildWeekFacts', () => {
  it('gives one fact per day, and nothing logged is not zero', () => {
    const facts = buildWeekFacts('2026-12-28', '2026-12-30', sources());
    expect(facts.map((f) => f.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);
    expect(facts[0]).toEqual({
      date: '2026-12-28',
      kcal: null,
      proteinG: 0,
      fiberG: null,
      slots: [],
      waterMl: 0,
      waterTargetMl: null,
      sleepMin: null,
      bedMin: null,
      weightKg: null,
      feeling: null,
      workouts: 0,
      walkMin: 0,
      targetKcal: null,
      proteinTargetG: null,
      fiberTargetG: null,
    });
  });

  it('adds up the food of the day; a meal without items is no meal', () => {
    const f = only({
      meals: [
        meal('dinner', [[500, 30, 4]]),
        meal('breakfast', [[300, 12, null], [null, null, 2.5]]),
        meal('lunch', []),
        meal('lunch', [[900, 50, 9]], '2026-12-27'),
      ],
    });
    expect(f).toMatchObject({ kcal: 800, proteinG: 42, fiberG: 6.5, slots: ['breakfast', 'dinner'] });
  });

  it('keeps fiber unknown when no food tells it', () => {
    expect(only({ meals: [meal('lunch', [[600, 30, null]])] }).fiberG).toBeNull();
  });

  it('uses the targets that were in use that day', () => {
    const targets = [
      { effective_from: '2026-12-29', kcal: 2000, protein_g: 150 },
      { effective_from: '2026-12-20', kcal: 1800, protein_g: 140 },
    ];
    const [monday, tuesday] = buildWeekFacts('2026-12-28', '2026-12-29', sources({ targets }));
    expect(monday).toMatchObject({ targetKcal: 1800, proteinTargetG: 140 });
    expect(tuesday).toMatchObject({ targetKcal: 2000, proteinTargetG: 150, fiberTargetG: 28 });
  });

  it('takes the device night over the typed one, then the newest', () => {
    const night = (value: number, source: string, created: string) =>
      sample({ type: 'sleep_session', value, source, created_at: created, start_at: '2026-12-27T16:10:00Z' });
    const typed = night(400, 'manual', '2026-12-28T05:00:00Z');
    expect(only({ samples: [typed, night(430, 'healthkit', '2026-12-28T01:00:00Z')] }).sleepMin).toBe(430);
    expect(only({ samples: [night(300, 'manual', '2026-12-28T01:00:00Z'), typed] })).toMatchObject({ sleepMin: 400, bedMin: 23 * 60 + 10 });
  });

  it('counts water, the last feeling and the longest walk', () => {
    const cardio = (activity: string, value: number) => sample({ type: 'cardio_session', value, metadata: { activity } });
    const f = only({
      samples: [
        sample({ value: 250 }),
        sample({ value: 500 }),
        sample({ type: 'feeling', value: 2, created_at: `${DAY}T00:10:00Z` }),
        sample({ type: 'feeling', value: 4, created_at: `${DAY}T00:20:00Z` }),
        cardio('walk', 15),
        cardio('walk', 25),
        cardio('run', 40),
      ],
    });
    expect(f).toMatchObject({ waterMl: 750, feeling: 4, walkMin: 25 });
  });

  it('knows a weight only on the day it was measured, but sets the water target from the last one', () => {
    const weighIns = [{ date: '2026-12-20', weightKg: 70 }];
    const f = only({ weighIns, isTrainingDay: () => true });
    expect(f.weightKg).toBeNull();
    expect(f.waterTargetMl).toBe(health.waterTargetMl({ weightKg: 70, isTrainingDay: true }));
    expect(only({ weighIns: [{ date: DAY, weightKg: 70 }, { date: DAY, weightKg: 71 }] }).weightKg).toBe(70.5);
  });

  it('counts every completed workout of the day', () => {
    expect(only({ workouts: [DAY, DAY, '2026-12-27'] }).workouts).toBe(2);
  });
});

it('factsBetween and bedtimesOf', () => {
  const facts = buildWeekFacts('2026-12-26', '2026-12-29', sources({ samples: [sample({ type: 'sleep_session', value: 400, start_at: '2026-12-27T17:20:00Z' })] }));
  expect(factsBetween(facts, '2026-12-27', '2026-12-28').map((f) => f.date)).toEqual(['2026-12-27', '2026-12-28']);
  expect(bedtimesOf(facts)).toEqual([20]);
});
