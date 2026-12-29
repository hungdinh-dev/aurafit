import { nutrition } from '@aurafit/core';

import { parseExplanation } from '@/features/nutrition/api';

import { energySteps, goalLine, paceRows, startWeightKg } from '../whyNumbers';

/** A sample person, not a real one. */
const INPUT: nutrition.PlanInput = {
  sex: 'male',
  ageYears: 30,
  heightCm: 170,
  weightKg: 70,
  activityLevel: 'light',
  goal: 'lose_fat',
  pace: 'medium',
  startDate: '2026-12-07',
  targetWeightKg: 66,
};
const planOf = (over: Partial<nutrition.PlanInput> = {}) => nutrition.planSummary({ ...INPUT, ...over });
const rowOf = (plan: nutrition.PlanSummary) => ({ kcal: plan.kcal, tdee_kcal: plan.tdeeKcal });
const explained = (plan: nutrition.PlanSummary) => parseExplanation({ ...plan.result.explanation });

describe('goalLine', () => {
  const base = { goal: 'lose_fat', startKg: 70.04, targetKg: 66, nowKg: 68.7, hideNumbers: false } as const;

  it('names the way from the start to the target', () => {
    expect(goalLine(base)).toEqual({ key: 'down', fromKg: 70, toKg: 66 });
    expect(goalLine({ ...base, goal: 'gain_muscle', targetKg: 74 })).toEqual({ key: 'up', fromKg: 70, toKg: 74 });
    expect(goalLine({ ...base, goal: 'maintain', targetKg: null })).toEqual({ key: 'keep', kg: 68.7 });
  });

  it('says only the goal when the numbers are hidden, missing or make no way', () => {
    const name = { key: 'name' };
    expect(goalLine({ ...base, hideNumbers: true })).toEqual(name);
    expect(goalLine({ ...base, targetKg: null })).toEqual(name);
    expect(goalLine({ ...base, startKg: null })).toEqual(name);
    expect(goalLine({ ...base, startKg: 66 })).toEqual(name);
    expect(goalLine({ ...base, startKg: 65 })).toEqual(name);
    expect(goalLine({ ...base, goal: 'maintain', nowKg: null })).toEqual(name);
  });
});

describe('startWeightKg', () => {
  const weighIns = [
    { date: '2026-12-15', weightKg: 69.4 },
    { date: '2026-12-01', weightKg: 71 },
    { date: '2026-12-08', weightKg: 70.1 },
  ];

  it('takes the plan line, else the first weigh-in since the plan began', () => {
    expect(startWeightKg({ planFromKg: 70.2, start: '2026-12-07', weighIns })).toBe(70.2);
    expect(startWeightKg({ planFromKg: null, start: '2026-12-07', weighIns })).toBe(70.1);
    expect(startWeightKg({ planFromKg: null, start: '2026-12-20', weighIns })).toBeNull();
  });
});

describe('energySteps', () => {
  it('adds up to the calories on the screen', () => {
    for (const plan of [planOf(), planOf({ pace: 'fast' }), planOf({ goal: 'gain_muscle', targetWeightKg: 74 })]) {
      const s = energySteps(rowOf(plan), explained(plan), plan)!;
      expect(s.rest!.restKcal + s.rest!.moveKcal).toBe(s.burnKcal);
      expect(s.burnKcal + s.change!.kcal).toBe(s.eatKcal);
      expect(s.eatKcal).toBe(plan.kcal);
      expect(s.change!.kgPerWeek).toBeCloseTo(plan.effectiveKgPerWeek, 2);
    }
  });

  it('has no step for eating less when the weight should stay: the rest is rounding', () => {
    const plan = planOf({ goal: 'maintain', targetWeightKg: null });
    expect(energySteps(rowOf(plan), explained(plan), plan)!.change).toBeNull();
  });

  it('shows the total alone when the resting burn does not fit under it', () => {
    const plan = planOf();
    expect(energySteps({ kcal: 1400, tdee_kcal: 1500 }, { bmrKcal: 1600 }, plan)!.rest).toBeNull();
  });

  it('takes missing numbers from the plan, but no rate that belongs to other calories', () => {
    const plan = planOf();
    const same = energySteps({ kcal: plan.kcal, tdee_kcal: null }, {}, plan)!;
    expect(same.burnKcal).toBe(plan.tdeeKcal);
    expect(same.change!.kgPerWeek).toBe(plan.effectiveKgPerWeek);
    expect(energySteps({ kcal: plan.kcal - 100, tdee_kcal: null }, {}, plan)!.change!.kgPerWeek).toBeNull();
    expect(energySteps({ kcal: 1800, tdee_kcal: null }, {}, null)).toBeNull();
  });
});

describe('paceRows', () => {
  const compare = nutrition.PLAN_PACES.map((pace) => ({ pace, plan: planOf({ pace }) }));

  it('compares three paces, the one in use with the saved numbers', () => {
    const rows = paceRows(compare, 'medium', { kcal: 1840, kgPerWeek: 0.34 });
    expect(rows.map((r) => r.pace)).toEqual(['slow', 'medium', 'fast']);
    expect(rows[1]).toMatchObject({ kcal: 1840, kgPerWeek: 0.34, current: true });
    expect(rows[0]).toMatchObject({ kcal: compare[0]!.plan.kcal, current: false });
    expect(rows.every((r) => Number.isInteger(r.weeks))).toBe(true);
  });

  it('shows "express" only to somebody who uses it', () => {
    expect(paceRows(compare, 'hard', null).map((r) => r.pace)).toContain('hard');
    expect(paceRows(compare, null, null).some((r) => r.current)).toBe(false);
  });

  it('has no weeks without a target weight', () => {
    const open = nutrition.PLAN_PACES.map((pace) => ({ pace, plan: planOf({ pace, targetWeightKg: null }) }));
    expect(paceRows(open, 'slow', null)[0]!.weeks).toBeNull();
  });
});
