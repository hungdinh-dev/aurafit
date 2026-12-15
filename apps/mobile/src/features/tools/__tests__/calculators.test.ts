import { health, nutrition } from '@aurafit/core';

import {
  BMI_GAUGE,
  applyPreset,
  bmiGaugePosition,
  bmiGaugeSegments,
  computeBodyView,
  computeMacroView,
  computeNeedsView,
  defaultMacroInputs,
  defaultNeedsInputs,
  hubValues,
  knownHeight,
  referenceTdee,
  resolveBodyInputs,
  startKcal,
  withFatShare,
  withProtein,
  type CalculatorContext,
} from '../calculators';
import { EXAMPLE_INPUTS, computeTdeeResult, resolveInputs } from '../tdee';

const SIGNED_OUT: CalculatorContext = { prefill: {}, currentTargets: null, goalType: null };
const PROFILE: CalculatorContext = {
  prefill: { sex: 'female', ageYears: 32, heightCm: 160, weightKg: 61.2, activity: 'light', goal: 'maintain' },
  currentTargets: { kcal: 1750, tdeeKcal: 1820, protein_g: 98, carb_g: 213, fat_g: 49 },
  goalType: 'maintain',
};

describe('start values', () => {
  it('signed out: example body, the TDEE calculator’s fat-loss kcal, no height cap', () => {
    const example = computeTdeeResult(resolveInputs({}, {}));
    expect(startKcal(SIGNED_OUT)).toBe(example.selected.targets.kcal);
    expect(referenceTdee(SIGNED_OUT)).toBe(example.energy.tdeeKcal);
    expect(knownHeight(SIGNED_OUT)).toBeNull();
    const macro = defaultMacroInputs(SIGNED_OUT);
    expect(macro).toMatchObject({ weightKg: EXAMPLE_INPUTS.weightKg, preset: 'high_protein', proteinGPerKg: 2.2, fatShare: 0.25 });
  });

  it('signed in: today’s target row and its TDEE, the stored goal', () => {
    expect(startKcal(PROFILE)).toBe(1750);
    expect(referenceTdee(PROFILE)).toBe(1820);
    expect(defaultMacroInputs(PROFILE)).toMatchObject({ kcal: 1750, weightKg: 61.2, preset: 'custom', proteinGPerKg: 1.6 });
    expect(defaultNeedsInputs({ ...PROFILE, goalType: 'recomp' }).goal).toBe('lose_fat');
  });

  it('keeps the start kcal inside the calculator range', () => {
    const low = { ...PROFILE, currentTargets: { ...PROFILE.currentTargets!, kcal: 1100 } };
    expect(startKcal(low)).toBe(nutrition.MACRO_LIMITS.kcal.min);
  });
});

describe('macro inputs', () => {
  const base = defaultMacroInputs(SIGNED_OUT);

  it('a preset sets protein and fat; keto keeps the last fat share', () => {
    expect(applyPreset(base, 'balanced')).toMatchObject({ preset: 'balanced', proteinGPerKg: 1.6, fatShare: 0.3 });
    expect(applyPreset({ ...base, fatShare: 0.35 }, 'keto')).toMatchObject({ preset: 'keto', proteinGPerKg: 1.6, fatShare: 0.35 });
    expect(applyPreset(base, 'custom')).toMatchObject({ preset: 'custom', proteinGPerKg: 2.2 });
  });

  it('moving a value leaves the preset (keto stays keto when protein moves) and clamps', () => {
    expect(withProtein(base, 2.0).preset).toBe('custom');
    expect(withProtein(applyPreset(base, 'balanced'), 1.7).preset).toBe('custom');
    expect(withProtein(applyPreset(base, 'keto'), 1.8).preset).toBe('keto');
    expect(withProtein(base, 3).proteinGPerKg).toBe(2.6);
    expect(withFatShare(withProtein(base, 2.0), 0.45).preset).toBe('low_carb');
    expect(withFatShare(base, 0.7).fatShare).toBe(0.5);
  });

  it('example: 74 kg, no height cap, 2.0 g/kg + 25 % → P 148 · F 58 (mockup)', () => {
    const v = computeMacroView({ ...withProtein(base, 2.0), kcal: 2100 }, null);
    expect([v.result.protein_g, v.result.fat_g, v.result.carb_g]).toEqual([148, 58, 247]);
    expect(v.referenceWeightKg).toBe(74);
    expect(v.meal).toEqual({ kcal: 700, protein_g: 49, carb_g: 82, fat_g: 19 });
  });

  it('caps the reference weight at BMI 25 when the height is known', () => {
    // 100 kg, 170 cm: 25 × 1.7² = 72.25 kg → protein 2.2 × 72.25 = 158.95 → 159 g
    const v = computeMacroView({ ...base, weightKg: 100, kcal: 2200 }, 170);
    expect(v.referenceWeightKg).toBe(72.3);
    expect(v.result.protein_g).toBe(159);
  });
});

describe('body inputs', () => {
  it('example values, then the profile and the latest waist reading', () => {
    expect(resolveBodyInputs({}, {}, null)).toEqual({
      sex: 'male',
      heightCm: 172,
      weightKg: 74,
      neckCm: 38,
      waistCm: 85,
      hipCm: 98,
      targetBodyFatPct: 15,
    });
    const r = resolveBodyInputs({}, { sex: 'female', heightCm: 160, weightKg: 58 }, 77.26);
    expect(r).toMatchObject({ sex: 'female', heightCm: 160, weightKg: 58, neckCm: 32, waistCm: 77.5, targetBodyFatPct: 22 });
    // Edits win; a new sex brings its own example neck.
    expect(resolveBodyInputs({ sex: 'female', waistCm: 70 }, {}, 90)).toMatchObject({ neckCm: 32, waistCm: 70 });
  });

  it('example (172 cm, 74 kg, neck 38, waist 85) → BMI 25.0 obese (Asian), 17.4 % fat, WHtR 0.49', () => {
    const v = computeBodyView(resolveBodyInputs({}, {}, null));
    expect(v).toMatchObject({
      bmi: 25,
      category: 'obese',
      range: { minKg: 54.8, maxKg: 67.7 },
      // 74 − 67.7
      rangeStatus: { side: 'above', kg: 6.3 },
      bodyFatPct: 17.4,
      bodyFatCategory: 'fitness',
      composition: { leanKg: 61.1, fatKg: 12.9 },
      whtr: 0.49,
      whtrBand: 'healthy',
      // 61.1 / 0.85
      weightAtTarget: 71.9,
    });
  });

  it('no body-fat result for impossible tape values', () => {
    const v = computeBodyView(resolveBodyInputs({ waistCm: 38 }, {}, null));
    expect([v.bodyFatPct, v.composition, v.weightAtTarget]).toEqual([null, null, null]);
  });

  it('BMI bar: 15–32 scale with the Asian cut-offs as segment edges', () => {
    expect(bmiGaugeSegments().map((s) => s.flex)).toEqual([3.5, 4.5, 2, 7]);
    expect(bmiGaugePosition(BMI_GAUGE.min)).toBe(0);
    expect(bmiGaugePosition(40)).toBe(1);
    expect(bmiGaugePosition(23)).toBeCloseTo(8 / 17, 10);
  });
});

describe('daily needs', () => {
  it('water equals the Today target at 0 h; protein suggests the app’s g/kg', () => {
    const inputs = defaultNeedsInputs(PROFILE);
    expect(inputs).toMatchObject({ weightKg: 61.2, kcal: 1750, exerciseHours: 0, climate: 'normal', goal: 'maintain' });
    const v = computeNeedsView(inputs, knownHeight(PROFILE));
    expect(v.water.totalMl).toBe(health.waterTargetMl({ weightKg: 61.2 }));
    // 61.2 × 1.6 = 97.9 → 98 (BMI 23.9: not capped) – the same as the target row's protein.
    expect(v.protein.suggestedG).toBe(98);
    // 1,750 × 14 / 1,000 = 24.5 → 25
    expect(v.fiberG).toBe(25);
  });
});

describe('hubValues', () => {
  it('reads the target row for macros and computes the rest', () => {
    const inputs = resolveInputs({}, PROFILE.prefill);
    const v = hubValues({ ...PROFILE, inputs });
    // 61.2 / 1.6² = 23.9
    expect(v.body).toEqual({ bmi: 23.9, category: 'overweight', bodyFatPct: null });
    expect(v.macro).toEqual({ kcal: 1750, protein_g: 98, carb_g: 213, fat_g: 49 });
    expect(v.needs).toEqual({ waterMl: 2150, proteinG: 98, fiberG: 25 });
  });
});
