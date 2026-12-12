import {
  BODY_FAT_PCT_RANGE,
  ROADMAP_MAX_WEEKS,
  ROADMAP_MIN_WEEKS,
  bmrKatchMcArdle,
  calculateEnergy,
  calculatorTargets,
  chooseBmrFormula,
  estimateBand,
  estimateBmr,
  isFasterThanAdvised,
  leanBodyMassKg,
  projectWeightPath,
  weeklyChangeShare,
  weightLossBlockers,
  type CalculatorInput,
} from './calculator';
import { bmr } from './energy';
import { computeTargets } from './targets';
import type { ActivityLevel, GoalType, ResolvedPace, Sex } from './types';

/** Spec §3.11 case A: male, 30 y, 175 cm, 75 kg, 15 % fat, factor 1.55. */
const caseA: CalculatorInput = { sex: 'male', ageYears: 30, heightCm: 175, weightKg: 75, activityLevel: 'moderate' };

describe('BMR formulas (spec §3.2)', () => {
  it('Katch–McArdle matches case A3 (LBM 63.75 → 1,747)', () => {
    expect(leanBodyMassKg(75, 15)).toBeCloseTo(63.75, 6);
    expect(bmrKatchMcArdle(63.75)).toBeCloseTo(1747, 6);
    expect(() => bmrKatchMcArdle(0)).toThrow('lean_mass_must_be_positive');
  });

  it('defaults to Mifflin–St Jeor without body fat (case A1 = 1,698.75)', () => {
    expect(estimateBmr(caseA)).toEqual({ kcal: 1698.75, formula: 'mifflin_st_jeor', reason: 'no_body_fat', leanMassKg: null });
  });

  it('switches to Katch–McArdle with a plausible, non-obese body fat', () => {
    expect(estimateBmr({ ...caseA, bodyFatPct: 15 })).toMatchObject({
      formula: 'katch_mcardle',
      reason: 'body_fat_known',
      leanMassKg: 63.75,
    });
    expect(estimateBmr({ ...caseA, bodyFatPct: 15 }).kcal).toBeCloseTo(1747, 6);
  });

  it('keeps Mifflin–St Jeor for obese or implausible body fat', () => {
    expect(chooseBmrFormula({ sex: 'male', bodyFatPct: 25 })).toEqual({ formula: 'mifflin_st_jeor', reason: 'body_fat_obese' });
    expect(chooseBmrFormula({ sex: 'male', bodyFatPct: 24.9 }).formula).toBe('katch_mcardle');
    expect(chooseBmrFormula({ sex: 'female', bodyFatPct: 31 }).formula).toBe('katch_mcardle');
    expect(chooseBmrFormula({ sex: 'female', bodyFatPct: 32 }).reason).toBe('body_fat_obese');
    expect(chooseBmrFormula({ sex: null, bodyFatPct: 26 }).reason).toBe('body_fat_obese');
    expect(chooseBmrFormula({ sex: 'male', bodyFatPct: BODY_FAT_PCT_RANGE.min - 1 }).reason).toBe('body_fat_out_of_range');
    expect(chooseBmrFormula({ sex: 'male', bodyFatPct: Number.NaN }).reason).toBe('body_fat_out_of_range');
    expect(chooseBmrFormula({ sex: 'male', bodyFatPct: null }).reason).toBe('no_body_fat');
  });
});

describe('energy + band', () => {
  it('case A5: TDEE = 1,698.75 × 1.55 = 2,633, band 2,370–2,900 (spec §3.0)', () => {
    const e = calculateEnergy(caseA);
    expect(e.tdeeKcal).toBe(2633);
    expect(e.activityFactor).toBe(1.55);
    expect(e.band).toEqual({ low: 2370, high: 2900 });
    expect(e.floorKcal).toBe(1700); // ceil10(max(1,698.75, 1,500))
    expect(estimateBand(2633, 0.1)).toEqual({ low: 2370, high: 2900 });
  });

  it('the safety floor follows the chosen formula', () => {
    // Katch BMR 1,747 > Mifflin 1,698.75 → floor 1,750 instead of 1,700.
    expect(calculateEnergy({ ...caseA, bodyFatPct: 15 }).floorKcal).toBe(1750);
  });
});

describe('calculatorTargets', () => {
  const bodies: { sex: Sex; ageYears: number; heightCm: number; weightKg: number; activityLevel: ActivityLevel }[] = [
    { sex: 'male', ageYears: 28, heightCm: 172, weightKg: 74, activityLevel: 'moderate' },
    { sex: 'female', ageYears: 45, heightCm: 155, weightKg: 52, activityLevel: 'sedentary' },
    { sex: 'female', ageYears: 25, heightCm: 155, weightKg: 52, activityLevel: 'light' },
    { sex: 'male', ageYears: 40, heightCm: 168, weightKg: 130, activityLevel: 'very_active' },
  ];
  const plans: { goal: GoalType; pace: ResolvedPace | null }[] = [
    { goal: 'lose_fat', pace: 'slow' },
    { goal: 'lose_fat', pace: 'medium' },
    { goal: 'lose_fat', pace: 'fast' },
    { goal: 'maintain', pace: null },
    { goal: 'gain_muscle', pace: 'slow' },
    { goal: 'gain_muscle', pace: 'medium' },
    { goal: 'gain_muscle', pace: 'fast' },
  ];

  it.each(bodies)('without body fat it stores exactly what computeTargets (onboarding) stores – %o', (body) => {
    for (const plan of plans) {
      const mine = calculatorTargets({ ...body, ...plan });
      const onboarding = computeTargets({ ...body, goal: plan.goal, pace: plan.pace ?? 'auto' });
      expect(mine.targets).toEqual(onboarding.targets);
      expect(mine.explanation).toEqual(onboarding.explanation);
    }
  });

  it('uses the Katch–McArdle BMR for TDEE, floor and explanation', () => {
    const r = calculatorTargets({ ...caseA, bodyFatPct: 15, goal: 'lose_fat', pace: 'medium' });
    expect(r.energy.bmr.formula).toBe('katch_mcardle');
    expect(r.explanation.bmrKcal).toBe(1747);
    expect(r.targets.tdee_kcal).toBe(Math.round(1747 * 1.55)); // 2,708
    expect(r.targets.kcal).toBe(2300); // 0.5 % × 75 kg ≈ 412.5 kcal: 2,708 − 412.5 = 2,295.5 → 2,300 (NUT-17)
    expect(r.explanation.floorKcal).toBe(1750);
  });

  it('clamps to the floor and reports the slower effective rate (mockup "result-floor")', () => {
    // Woman 45 y, 155 cm, 52 kg, sedentary: BMR 1,102.75 → TDEE 1,323; floor 1,200.
    const r = calculatorTargets({ ...bodies[1]!, goal: 'lose_fat', pace: 'fast' });
    expect(r.energy.tdeeKcal).toBe(1323);
    expect(r.targets.kcal).toBe(1200);
    expect(r.explanation.floorApplied).toBe(true);
    expect(r.explanation.effectiveKgPerWeek).toBeCloseTo((-123 * 7) / 7700, 3);
    expect(r.fasterThanAdvised).toBe(false);
  });

  it('paces are a share of body weight (NUT-17), so a light body is never pushed past the advised rate', () => {
    const light = { sex: 'female' as const, ageYears: 30, heightCm: 160, weightKg: 60, activityLevel: 'active' as const };
    const fast = calculatorTargets({ ...light, goal: 'lose_fat', pace: 'fast' });
    expect(fast.explanation.plannedKgPerWeek).toBeCloseTo(-0.45, 3); // 0.75 % × 60 kg (was a fixed 0.75 kg)
    expect(fast.fasterThanAdvised).toBe(false); // 0.45 < 1 % (0.6 kg)
    expect(calculatorTargets({ ...light, goal: 'lose_fat', pace: 'medium' }).fasterThanAdvised).toBe(false);
    const gain = calculatorTargets({ ...light, goal: 'gain_muscle', pace: 'fast' });
    expect(gain.explanation.plannedKgPerWeek).toBeCloseTo(0.3, 3); // 0.5 % × 60 kg (was 0.4 kg)
    expect(gain.fasterThanAdvised).toBe(false); // exactly 0.5 % is fine
    expect(calculatorTargets({ ...light, goal: 'maintain', pace: null }).fasterThanAdvised).toBe(false);
  });

  it('ignores the pace for maintain', () => {
    const r = calculatorTargets({ ...caseA, goal: 'maintain', pace: 'fast' });
    expect(r.targets.kcal).toBe(2630);
    expect(r.explanation.resolvedPace).toBeNull();
    expect(r.explanation.requestedPace).toBe('auto');
  });
});

describe('rate helpers', () => {
  it('weekly share of body weight', () => {
    expect(weeklyChangeShare(-0.5, 50)).toBeCloseTo(0.01, 9);
    expect(weeklyChangeShare(0.5, 0)).toBe(0);
    expect(isFasterThanAdvised(-0.5, 50)).toBe(false); // exactly 1 % is fine
    expect(isFasterThanAdvised(-0.51, 50)).toBe(true);
    expect(isFasterThanAdvised(0.25, 50)).toBe(false); // exactly 0.5 %
    expect(isFasterThanAdvised(0.26, 50)).toBe(true);
    expect(isFasterThanAdvised(0, 50)).toBe(false);
  });

  it('weightLossBlockers (spec §3.0)', () => {
    expect(weightLossBlockers({ ageYears: 30, weightKg: 70, heightCm: 170 })).toEqual([]);
    expect(weightLossBlockers({ ageYears: 17, weightKg: 70, heightCm: 170 })).toEqual(['under_18']);
    expect(weightLossBlockers({ ageYears: 30, weightKg: 50, heightCm: 170 })).toEqual(['underweight']); // BMI 17.3
    const tiny = { sex: 'female' as const, ageYears: 70, heightCm: 148, weightKg: 45, activityLevel: 'sedentary' as const };
    const energy = calculateEnergy(tiny);
    expect(energy.tdeeKcal).toBeLessThanOrEqual(energy.floorKcal);
    expect(weightLossBlockers({ ...tiny, energy })).toEqual(['at_floor']);
    expect(weightLossBlockers({ ...caseA, energy: calculateEnergy(caseA) })).toEqual([]);
  });

  it('Mifflin import is the one in energy.ts', () => {
    expect(estimateBmr(caseA).kcal).toBe(bmr(caseA));
  });
});

describe('projectWeightPath (roadmap)', () => {
  it('reaches the target and then holds (74 → 68 kg at −0.5 kg/week)', () => {
    const p = projectWeightPath({ startKg: 74, targetKg: 68, kgPerWeek: -0.5 });
    expect(p.reachWeek).toBe(12);
    expect(p.weeks).toBe(16); // ceil(13 / 4) × 4
    expect(p.points).toHaveLength(17);
    expect(p.points[0]).toEqual({ week: 0, weightKg: 74 });
    expect(p.points[12]).toEqual({ week: 12, weightKg: 68 });
    expect(p.points[16]).toEqual({ week: 16, weightKg: 68 });
  });

  it('uses at least 12 weeks', () => {
    const p = projectWeightPath({ startKg: 70, targetKg: 69, kgPerWeek: -0.5 });
    expect(p.reachWeek).toBe(2);
    expect(p.weeks).toBe(ROADMAP_MIN_WEEKS);
  });

  it('caps the horizon at 2 years', () => {
    const p = projectWeightPath({ startKg: 150, targetKg: 80, kgPerWeek: -0.25 });
    expect(p.reachWeek).toBe(280);
    expect(p.weeks).toBe(ROADMAP_MAX_WEEKS);
    expect(p.points[ROADMAP_MAX_WEEKS]!.weightKg).toBe(124);
  });

  it('wrong direction, no target and maintain: no reach week, straight line', () => {
    expect(projectWeightPath({ startKg: 70, targetKg: 75, kgPerWeek: -0.5 })).toMatchObject({ reachWeek: null, weeks: 12 });
    const none = projectWeightPath({ startKg: 70, targetKg: null, kgPerWeek: 0.25 });
    expect(none.reachWeek).toBeNull();
    expect(none.points[12]!.weightKg).toBe(73);
    const keep = projectWeightPath({ startKg: 70, targetKg: 70, kgPerWeek: 0 });
    expect(keep.reachWeek).toBe(0);
    expect(keep.points.every((pt) => pt.weightKg === 70)).toBe(true);
  });

  it('gaining towards a higher target', () => {
    const p = projectWeightPath({ startKg: 60, targetKg: 62, kgPerWeek: 0.25 });
    expect(p.reachWeek).toBe(8);
    expect(p.points[8]!.weightKg).toBe(62);
    expect(p.points[12]!.weightKg).toBe(62);
  });
});
