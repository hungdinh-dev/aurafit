import { nutrition, time } from '@aurafit/core';

import { toolsIn } from '../registry';
import {
  EXAMPLE_INPUTS,
  birthDateForAge,
  computeTdeeResult,
  needsActivityConfirmation,
  parseDecimal,
  prefillFromProfile,
  profileChanges,
  resolveInputs,
  targetLimits,
  targetWeightFor,
  type ProfileSnapshot,
  type TdeeInputs,
} from '../tdee';

const TODAY = '2026-12-10';
const PROFILE: ProfileSnapshot = {
  sex: 'female',
  birth_date: '1994-07-01',
  height_cm: 160,
  activity_level: 'light',
  body_fat_pct: null,
  experience_level: 'beginner',
};

describe('prefillFromProfile', () => {
  it('reads sex, age, height, activity, latest weight and the goal', () => {
    const p = prefillFromProfile({
      profile: PROFILE,
      latestWeight: { date: '2026-12-08', weightKg: 61.24 },
      goal: { goal_type: 'lose_fat', pace: 'slow', target_weight_kg: 56 },
      today: TODAY,
    });
    expect(p.values).toEqual({
      sex: 'female',
      ageYears: 32,
      heightCm: 160,
      activity: 'light',
      weightKg: 61.2,
      goal: 'lose_fat',
      pace: 'slow',
      targetWeightKg: 56,
    });
    expect(p.missing).toEqual([]);
    expect(p.profileAge).toBe(32);
  });

  it('resolves an "auto" pace like onboarding and lists missing fields', () => {
    const p = prefillFromProfile({
      profile: { ...PROFILE, sex: null, activity_level: null },
      latestWeight: { date: '2026-12-08', weightKg: 70 },
      goal: { goal_type: 'gain_muscle', pace: 'auto', target_weight_kg: null },
      today: TODAY,
    });
    expect(p.values.pace).toBe('medium'); // beginner → medium gain
    expect(p.missing).toEqual(['sex', 'activity']);
  });

  it('falls back to examples when signed out', () => {
    const p = prefillFromProfile({ profile: null, latestWeight: null, goal: null, today: TODAY });
    expect(p.values).toEqual({});
    expect(p.missing).toEqual(['sex', 'age', 'height', 'weight', 'activity']);
    expect(resolveInputs({}, p.values)).toEqual(EXAMPLE_INPUTS);
  });

  it('keeps a plausible body fat % and switches the formula on', () => {
    const p = prefillFromProfile({ profile: { ...PROFILE, body_fat_pct: 27.6 }, latestWeight: null, goal: null, today: TODAY });
    expect(p.values.knowsBodyFat).toBe(true);
    expect(p.values.bodyFatPct).toBe(28);
  });
});

describe('target weight', () => {
  it('keeps a target on the goal side, otherwise uses a default', () => {
    expect(targetWeightFor('lose_fat', 74, 172, 68)).toBe(68);
    expect(targetWeightFor('lose_fat', 74, 172, 80)).toBe(69);
    expect(targetWeightFor('gain_muscle', 74, 172, 68)).toBe(77);
    expect(targetWeightFor('maintain', 74.2, 172, 68)).toBe(74);
  });

  it('never defaults a loss target below a BMI of 18.5', () => {
    // 160 cm: BMI 18.5 = 47.36 kg → 47.5
    expect(targetWeightFor('lose_fat', 50, 160, null)).toBe(47.5);
  });

  it('follows goal changes in resolveInputs', () => {
    const lose = resolveInputs({ goal: 'lose_fat', targetWeightKg: 70 }, { weightKg: 74 });
    expect(lose.targetWeightKg).toBe(70);
    const gain = resolveInputs({ goal: 'gain_muscle', targetWeightKg: 70 }, { weightKg: 74 });
    expect(gain.targetWeightKg).toBe(77);
  });

  it('limits the target stepper to the goal side', () => {
    expect(targetLimits('lose_fat', 74)).toEqual({ min: 25, max: 73.5 });
    expect(targetLimits('gain_muscle', 74.2)).toEqual({ min: 75, max: 350 });
  });
});

describe('profileChanges', () => {
  const prefill = prefillFromProfile({
    profile: PROFILE,
    latestWeight: { date: '2026-12-08', weightKg: 61.2 },
    goal: null,
    today: TODAY,
  });
  const inputs: TdeeInputs = resolveInputs({}, prefill.values);

  it('is empty when nothing was edited', () => {
    expect(profileChanges(inputs, prefill)).toEqual([]);
  });

  it('lists edited fields', () => {
    const edited = { ...inputs, weightKg: 60.5, activity: 'moderate' as const, knowsBodyFat: true, bodyFatPct: 25 };
    expect(profileChanges(edited, prefill)).toEqual(['weight', 'activity', 'bodyFat']);
  });
});

describe('birthDateForAge', () => {
  it('gives the typed age today', () => {
    for (const today of ['2026-12-10', '2026-03-01', '2026-07-01']) {
      for (const age of [18, 32, 70]) {
        expect(time.ageOn(birthDateForAge(age, today), today)).toBe(age);
      }
    }
    expect(birthDateForAge(32, '2026-12-10')).toBe('1994-07-01');
    expect(birthDateForAge(32, '2026-03-01')).toBe('1993-07-01');
  });
});

describe('computeTdeeResult', () => {
  const base: TdeeInputs = {
    ...EXAMPLE_INPUTS,
    sex: 'male',
    ageYears: 30,
    heightCm: 175,
    weightKg: 75,
    activity: 'moderate',
    goal: 'lose_fat',
    pace: 'medium',
    targetWeightKg: 70,
  };

  it('offers three paces and picks the chosen one (spec case A, Mifflin)', () => {
    const r = computeTdeeResult(base);
    expect(r.energy.tdeeKcal).toBe(2633);
    expect(r.energy.band).toEqual({ low: 2370, high: 2900 });
    expect(r.options.map((o) => o.pace)).toEqual(['slow', 'medium', 'fast']);
    // Pace = % of body weight per week (NUT-17): 0.25 / 0.5 / 0.75 % of 75 kg ⇒ −206 / −413 / −619 kcal a day.
    expect(r.options.map((o) => o.result.targets.kcal)).toEqual([2430, 2220, 2010]);
    expect(r.pace).toBe('medium');
    expect(r.selected.targets.kcal).toBe(2220);
    // 5 kg at 0.375 kg a week.
    expect(r.options[1]!.reachWeek).toBe(14);
    expect(r.path.reachWeek).toBe(14);
    expect(r.targetKg).toBe(70);
    // Same numbers as onboarding's computeTargets for the same body and plan.
    const onboarding = nutrition.computeTargets({
      sex: 'male',
      ageYears: 30,
      heightCm: 175,
      weightKg: 75,
      activityLevel: 'moderate',
      goal: 'lose_fat',
      pace: 'medium',
    });
    expect(r.selected.targets).toEqual(onboarding.targets);
  });

  it('uses Katch-McArdle with body fat', () => {
    const r = computeTdeeResult({ ...base, knowsBodyFat: true, bodyFatPct: 15 });
    expect(r.energy.bmr.formula).toBe('katch_mcardle');
    expect(r.selected.targets.kcal).toBe(2300);
  });

  it('falls back to maintain when weight loss is blocked', () => {
    const r = computeTdeeResult({ ...base, ageYears: 16 });
    expect(r.blockers).toContain('under_18');
    expect(r.goal).toBe('maintain');
    expect(r.options).toEqual([]);
    expect(r.pace).toBeNull();
    expect(r.targetKg).toBeNull();
    expect(r.selected.targets.kcal).toBe(Math.round(r.energy.tdeeKcal / 10) * 10);
  });

  it('maintain has no pace options and a flat path', () => {
    const r = computeTdeeResult({ ...base, goal: 'maintain' });
    expect(r.options).toEqual([]);
    expect(r.path.points.every((p) => p.weightKg === 75)).toBe(true);
    expect(r.path.weeks).toBe(nutrition.ROADMAP_MIN_WEEKS);
  });
});

describe('helpers', () => {
  it('parses decimals with a comma or a dot', () => {
    expect(parseDecimal('74,5')).toBe(74.5);
    expect(parseDecimal(' 74.5 ')).toBe(74.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('7a')).toBeNull();
    expect(parseDecimal('-3')).toBeNull();
  });

  it('asks to confirm only the high activity levels', () => {
    expect(needsActivityConfirmation('moderate')).toBe(false);
    expect(needsActivityConfirmation('active')).toBe(true);
    expect(needsActivityConfirmation('very_active')).toBe(true);
  });

  it('shows only public tools when signed out', () => {
    expect(toolsIn('energy', false).map((x) => x.id)).toEqual(['tdee', 'body']);
    expect(toolsIn('nutrition', false).map((x) => x.id)).toEqual(['macro', 'water', 'recipes']);
    expect(toolsIn('nutrition', true).map((x) => x.id)).toEqual(['macro', 'water', 'mealplan', 'recipes']);
    expect(toolsIn('training', false)).toEqual([]);
    expect(toolsIn('training', true).map((x) => x.id)).toEqual(['plates']);
  });
});
