import { waterTargetMl } from '../health/water';

import { PROTEIN_RANGE_G_PER_KG, PROTEIN_GOALS, proteinGoalOf, proteinNeed, waterNeed } from './dailyNeeds';
import { PROTEIN_G_PER_KG, fiberTargetG, referenceWeightKg, splitMacros } from './targets';

describe('waterNeed', () => {
  it('base = the app water target (35 ml/kg, rounded to 50 ml)', () => {
    // 74 × 35 = 2,590 → 2,600
    expect(waterNeed({ weightKg: 74 })).toEqual({ baseMl: 2600, exerciseMl: 0, climateMl: 0, totalMl: 2600, glasses: 11 });
  });

  it('adds 500 ml per exercise hour and the climate extra', () => {
    // 2,600 + 500 + 500 = 3,600 ml = 14.4 glasses → 15
    expect(waterNeed({ weightKg: 74, exerciseHours: 1, climate: 'hot' })).toMatchObject({ totalMl: 3600, glasses: 15 });
    // 2,600 + 750 + 1,000
    expect(waterNeed({ weightKg: 74, exerciseHours: 1.5, climate: 'very_hot' }).totalMl).toBe(4350);
  });

  it('keeps the base within 1.5–4 L and the hours within 0–4', () => {
    expect(waterNeed({ weightKg: 40 }).baseMl).toBe(1500); // 1,400 → 1,500
    expect(waterNeed({ weightKg: 130 }).baseMl).toBe(4000); // 4,550 → 4,000
    expect(waterNeed({ weightKg: 74, exerciseHours: 10 }).exerciseMl).toBe(2000);
    expect(waterNeed({ weightKg: 74, exerciseHours: -1 }).exerciseMl).toBe(0);
  });

  it('one hour of exercise equals the Today target on a training day', () => {
    for (const w of [45, 58, 74, 96]) {
      expect(waterNeed({ weightKg: w, exerciseHours: 1 }).totalMl).toBe(waterTargetMl({ weightKg: w, isTrainingDay: true }));
      expect(waterNeed({ weightKg: w }).totalMl).toBe(waterTargetMl({ weightKg: w }));
    }
  });
});

describe('proteinNeed', () => {
  it('fat loss, 74 kg / 172 cm: reference 73.96 kg (BMI 25) → 133–163 g, suggests 163 g', () => {
    // ref = 25 × 1.72² = 73.96; 1.8 × 73.96 = 133.1; 2.2 × 73.96 = 162.7; 163 / 4 = 40.75
    expect(proteinNeed({ weightKg: 74, heightCm: 172, goal: 'lose_fat' })).toEqual({
      referenceWeightKg: 74,
      capped: true,
      lowG: 133,
      highG: 163,
      gPerKg: { low: 1.8, high: 2.2, suggested: 2.2 },
      suggestedG: 163,
      perMealG: 41,
    });
  });

  it('maintain, 60 kg / 160 cm (BMI 23.4, not capped) → 72–96 g', () => {
    const p = proteinNeed({ weightKg: 60, heightCm: 160, goal: 'maintain' });
    expect([p.lowG, p.highG, p.suggestedG, p.perMealG, p.capped]).toEqual([72, 96, 96, 24, false]);
  });

  it('muscle gain, 100 kg / 175 cm: reference 76.6 kg → suggests 1.8 g/kg = 138 g', () => {
    // ref = 25 × 1.75² = 76.5625; 1.6 × = 122.5 → 123; 2.2 × = 168.4; 1.8 × = 137.8
    const p = proteinNeed({ weightKg: 100, heightCm: 175, goal: 'gain_muscle' });
    expect([p.referenceWeightKg, p.lowG, p.highG, p.suggestedG]).toEqual([76.6, 123, 168, 138]);
  });

  it('uses the weight as is when the height is unknown', () => {
    const p = proteinNeed({ weightKg: 74, heightCm: null, goal: 'lose_fat' });
    expect([p.referenceWeightKg, p.capped, p.suggestedG]).toEqual([74, false, 163]);
  });

  it('suggests the app’s own g/kg, inside the shown range, with the same grams as the daily targets', () => {
    for (const goal of PROTEIN_GOALS) {
      const r = PROTEIN_RANGE_G_PER_KG[goal];
      expect(PROTEIN_G_PER_KG[goal]).toBeGreaterThanOrEqual(r.low);
      expect(PROTEIN_G_PER_KG[goal]).toBeLessThanOrEqual(r.high);
      for (const [w, h] of [
        [74, 172],
        [52, 155],
        [110, 178],
      ] as const) {
        const app = splitMacros({ kcal: 3000, referenceWeightKg: referenceWeightKg(w, h), proteinGPerKg: PROTEIN_G_PER_KG[goal] });
        expect(proteinNeed({ weightKg: w, heightCm: h, goal }).suggestedG).toBe(app.protein_g);
      }
    }
  });

  it('recomp eats like fat loss', () => {
    expect(proteinGoalOf('recomp')).toBe('lose_fat');
    expect(proteinGoalOf('maintain')).toBe('maintain');
  });
});

describe('fiber (targets.ts)', () => {
  it('14 g per 1,000 kcal', () => {
    // 2,100 × 14 / 1,000 = 29.4
    expect(fiberTargetG(2100)).toBe(29);
    expect(fiberTargetG(1800)).toBe(25);
  });
});
