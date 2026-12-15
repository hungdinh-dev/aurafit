import {
  KETO_CARB_G,
  KETO_CARB_MAX_G,
  MACRO_PRESETS,
  calculateMacros,
  macroDefaultsForGoal,
  matchingPreset,
  perMeal,
} from './macroCalculator';
import { PROTEIN_G_PER_KG, referenceWeightKg, splitMacros } from './targets';

describe('calculateMacros', () => {
  it('2,100 kcal, 74 kg, 2.0 g/kg, fat 25 % → P 148 · F 58 · C 247 g (ToolsHub mockup)', () => {
    // protein 74 × 2 = 148 g (592 kcal); fat max(0.6 × 74 = 44, 2100 × 0.25 / 9 = 58.3) = 58 g (522 kcal)
    // carb (2100 − 592 − 522) / 4 = 246.5 → 247 g
    const r = calculateMacros({ kcal: 2100, referenceWeightKg: 74, proteinGPerKg: 2, fatShare: 0.25 });
    expect([r.protein_g, r.fat_g, r.carb_g]).toEqual([148, 58, 247]);
    expect(r.fatMinG).toBe(44);
    expect(r.fatAtMinimum).toBe(false);
    expect(r.short).toBe(false);
    expect(r.kcal).toEqual({ protein: 592, carb: 988, fat: 522, total: 2102 });
    // 592 / 2102 = 28.2 %, 522 / 2102 = 24.8 % → carb 100 − 28 − 25
    expect(r.pct).toEqual({ protein: 28, fat: 25, carb: 47 });
  });

  it('raises fat to 0.6 g/kg when the share gives less', () => {
    // fat share 1500 × 0.2 / 9 = 33 g < 0.6 × 90 = 54 g; protein 1.6 × 90 = 144 g
    // carb (1500 − 576 − 486) / 4 = 109.5 → 110 g
    const r = calculateMacros({ kcal: 1500, referenceWeightKg: 90, proteinGPerKg: 1.6, fatShare: 0.2 });
    expect([r.protein_g, r.fat_g, r.carb_g]).toEqual([144, 54, 110]);
    expect(r.fatAtMinimum).toBe(true);
    expect(r.short).toBe(false);
  });

  it('flags kcal that do not cover protein + minimum fat (carb stays 0)', () => {
    // 260 g protein = 1,040 kcal + 60 g fat = 540 kcal > 1,200
    const r = calculateMacros({ kcal: 1200, referenceWeightKg: 100, proteinGPerKg: 2.6, fatShare: 0.3 });
    expect(r.carb_g).toBe(0);
    expect(r.short).toBe(true);
  });

  it('keto: carb fixed at 30 g, fat fills the rest', () => {
    // protein 1.6 × 74 = 118.4 → 118 g (472 kcal); carb 30 g (120 kcal); fat (2100 − 592) / 9 = 167.6 → 168 g
    const r = calculateMacros({ kcal: 2100, referenceWeightKg: 74, proteinGPerKg: 1.6, fatShare: null });
    expect([r.protein_g, r.carb_g, r.fat_g]).toEqual([118, KETO_CARB_G, 168]);
    expect(KETO_CARB_G).toBeLessThanOrEqual(KETO_CARB_MAX_G);
    expect(r.short).toBe(false);
  });

  it('keto: flags fat under its minimum', () => {
    // 1200 − 1040 − 120 = 40 kcal → 4 g fat < 60 g minimum
    const r = calculateMacros({ kcal: 1200, referenceWeightKg: 100, proteinGPerKg: 2.6, fatShare: null });
    expect(r.fat_g).toBe(4);
    expect(r.short).toBe(true);
  });

  it('"Nhiều protein" gives the same grams as the daily targets for fat loss', () => {
    const preset = MACRO_PRESETS.high_protein;
    expect(preset.proteinGPerKg).toBe(PROTEIN_G_PER_KG.lose_fat);
    for (const [kcal, w, h] of [
      [2100, 74, 172],
      [1650, 58, 158],
      [2480, 92, 180],
      [1900, 120, 170],
    ] as const) {
      const ref = referenceWeightKg(w, h);
      const app = splitMacros({ kcal, referenceWeightKg: ref, proteinGPerKg: PROTEIN_G_PER_KG.lose_fat });
      expect(app.trimmed).toBe(false);
      const r = calculateMacros({ kcal, referenceWeightKg: ref, proteinGPerKg: preset.proteinGPerKg, fatShare: preset.fatShare });
      expect([r.protein_g, r.fat_g, r.carb_g]).toEqual([app.protein_g, app.fat_g, app.carb_g]);
    }
  });

  it('rejects non-positive input', () => {
    expect(() => calculateMacros({ kcal: 0, referenceWeightKg: 70, proteinGPerKg: 2, fatShare: 0.25 })).toThrow(RangeError);
  });
});

describe('defaults and presets', () => {
  it('starts from the goal’s app values (protein per goal, fat 25 %)', () => {
    expect(macroDefaultsForGoal('lose_fat')).toEqual({ preset: 'high_protein', proteinGPerKg: 2.2, fatShare: 0.25 });
    expect(macroDefaultsForGoal('recomp')).toEqual({ preset: 'high_protein', proteinGPerKg: 2.2, fatShare: 0.25 });
    expect(macroDefaultsForGoal('maintain')).toEqual({ preset: 'custom', proteinGPerKg: 1.6, fatShare: 0.25 });
    expect(macroDefaultsForGoal('gain_muscle')).toEqual({ preset: 'custom', proteinGPerKg: 1.8, fatShare: 0.25 });
  });

  it('matches presets by value, never keto', () => {
    expect(matchingPreset(1.6, 0.3)).toBe('balanced');
    expect(matchingPreset(2.0, 0.45)).toBe('low_carb');
    expect(matchingPreset(2.0, 0.3)).toBe('custom');
  });
});

describe('perMeal', () => {
  it('splits evenly and rounds each value', () => {
    const day = { kcal: 2100, protein_g: 148, carb_g: 247, fat_g: 58 };
    // 148 / 3 = 49.3, 247 / 3 = 82.3, 58 / 3 = 19.3
    expect(perMeal(day, 3)).toEqual({ kcal: 700, protein_g: 49, carb_g: 82, fat_g: 19 });
    // 247 / 4 = 61.75, 58 / 4 = 14.5
    expect(perMeal(day, 4)).toEqual({ kcal: 525, protein_g: 37, carb_g: 62, fat_g: 15 });
    expect(() => perMeal(day, 0)).toThrow(RangeError);
  });
});
