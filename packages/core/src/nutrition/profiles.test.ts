/**
 * M1 "Done" criterion: 10 sample profiles produce the hand-calculated targets.
 *
 * Hand-calculation recipe (see targets.ts):
 *   BMR   = 10·kg + 6.25·cm − 5·age + s   (s: male +5, female −161, unknown −78)
 *   TDEE  = round(BMR × factor)            (1.2 / 1.375 / 1.55 / 1.725 / 1.9)
 *   delta = pct% × kg × 7700 / 7           (NUT-17: lose 0.25/0.5/0.75 %, gain 0.1/0.25/0.5 %)
 *           deficit ≤ 25 % TDEE and ≤ 1000 kcal · surplus ≤ 20 % TDEE (not rounded before kcal)
 *   kcal  = max(round10(TDEE + delta), ceil10(max(BMR, 1200 F | 1500 M/unknown)))
 *   refW  = min(kg, 25 × m²)
 *   P     = round(refW × 2.2 lose | 1.6 maintain | 1.8 gain)
 *   F     = max(round(refW × 0.6), round(kcal × 0.25 / 9))
 *   C     = round((kcal − 4P − 9F) / 4)
 *   sugar = floor(kcal / 40) · fiber = round(kcal × 14 / 1000) · sodium = 2000
 */
import { computeTargets, type TargetsInput } from './targets';
import type { NutritionTargets } from './types';

interface Case {
  name: string;
  input: TargetsInput;
  expected: NutritionTargets;
  floorApplied: boolean;
}

const cases: Case[] = [
  {
    // BMR = 800 + 1093.75 − 150 + 5 = 1748.75; TDEE = 1748.75×1.55 = 2710.56 → 2711
    // 0.5 % × 80 = 0.4 kg → 440 kcal; kcal = round10(2711 − 440 = 2271) = 2270 (floor 1750); refW = min(80, 76.5625)
    // P = round(168.44) = 168; F = max(46, round(63.06) = 63) = 63; C = (2270 − 672 − 567)/4 = 257.75 → 258
    // sugar floor(56.75) = 56; fiber round(31.78) = 32
    name: '1 · male 30y 175cm 80kg moderate, lose medium',
    input: { sex: 'male', ageYears: 30, heightCm: 175, weightKg: 80, activityLevel: 'moderate', goal: 'lose_fat', pace: 'medium' },
    expected: { tdee_kcal: 2711, kcal: 2270, protein_g: 168, carb_g: 258, fat_g: 63, sugar_g: 56, fiber_g: 32, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // BMR = 550 + 1000 − 125 − 161 = 1264; TDEE = 1264×1.375 = 1738
    // kcal = round10(1738) = 1740; refW = 55; P = 88; F = max(33, round(48.33)=48) = 48
    // C = (1740 − 352 − 432)/4 = 239; sugar floor(43.5) = 43; fiber round(24.36) = 24
    name: '2 · female 25y 160cm 55kg light, maintain',
    input: { sex: 'female', ageYears: 25, heightCm: 160, weightKg: 55, activityLevel: 'light', goal: 'maintain', pace: 'medium' },
    expected: { tdee_kcal: 1738, kcal: 1740, protein_g: 88, carb_g: 239, fat_g: 48, sugar_g: 43, fiber_g: 24, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // BMR = 600 + 1062.5 − 110 + 5 = 1557.5; TDEE = ×1.725 = 2686.69 → 2687
    // 0.25 % × 60 = 0.15 kg → +165 kcal; kcal = round10(2852) = 2850; refW 60; P = 108; F = max(36, 79.2→79) = 79
    // C = (2850 − 432 − 711)/4 = 426.75 → 427; sugar floor(71.25) = 71; fiber round(39.9) = 40
    name: '3 · male 22y 170cm 60kg active, gain medium',
    input: { sex: 'male', ageYears: 22, heightCm: 170, weightKg: 60, activityLevel: 'active', goal: 'gain_muscle', pace: 'medium' },
    expected: { tdee_kcal: 2687, kcal: 2850, protein_g: 108, carb_g: 427, fat_g: 79, sugar_g: 71, fiber_g: 40, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // BMR = 500 + 968.75 − 225 − 161 = 1082.75; TDEE = ×1.2 = 1299.3 → 1299
    // 0.75 % × 50 = 0.375 kg → 412.5, capped at 25 % TDEE = 324.75 → 974 → 970 < floor 1200 → kcal 1200
    // refW 50; P = 110; F = max(30, 33.3→33) = 33; C = (1200 − 440 − 297)/4 = 115.75 → 116
    // sugar 30; fiber round(16.8) = 17
    name: '4 · female 45y 155cm 50kg sedentary, lose fast → 1,200 floor',
    input: { sex: 'female', ageYears: 45, heightCm: 155, weightKg: 50, activityLevel: 'sedentary', goal: 'lose_fat', pace: 'fast' },
    expected: { tdee_kcal: 1299, kcal: 1200, protein_g: 110, carb_g: 116, fat_g: 33, sugar_g: 30, fiber_g: 17, sodium_mg: 2000 },
    floorApplied: true,
  },
  {
    // BMR = 1200 + 1125 − 175 + 5 = 2155; TDEE = ×1.2 = 2586
    // 0.75 % × 120 = 0.9 kg → 990, capped at 25 % TDEE = 646.5 → 1939.5 → 1940 < floor ceil10(max(2155, 1500)) = 2160 (BMR floor)
    // refW = min(120, 25×3.24 = 81) = 81; P = round(178.2) = 178; F = max(round(48.6)=49, 60) = 60
    // C = (2160 − 712 − 540)/4 = 227; sugar 54; fiber 30
    name: '5 · male 35y 180cm 120kg sedentary, lose fast → BMR floor + BMI-25 protein reference',
    input: { sex: 'male', ageYears: 35, heightCm: 180, weightKg: 120, activityLevel: 'sedentary', goal: 'lose_fat', pace: 'fast' },
    expected: { tdee_kcal: 2586, kcal: 2160, protein_g: 178, carb_g: 227, fat_g: 60, sugar_g: 54, fiber_g: 30, sodium_mg: 2000 },
    floorApplied: true,
  },
  {
    // unknown sex: s = −78. BMR = 700 + 1031.25 − 200 − 78 = 1453.25; TDEE = ×1.55 = 2252.54 → 2253
    // kcal = 2250 (floor uses 1500); refW = min(70, 68.0625); P = round(108.9) = 109
    // F = max(round(40.84)=41, 62.5→63) = 63; C = (2250 − 436 − 567)/4 = 311.75 → 312
    // sugar floor(56.25) = 56; fiber 31.5 → 32
    name: '6 · unknown sex 40y 165cm 70kg moderate, maintain',
    input: { sex: null, ageYears: 40, heightCm: 165, weightKg: 70, activityLevel: 'moderate', goal: 'maintain', pace: 'auto' },
    expected: { tdee_kcal: 2253, kcal: 2250, protein_g: 109, carb_g: 312, fat_g: 63, sugar_g: 56, fiber_g: 32, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // auto pace: female body fat 34 % ≥ 32 → fast (0.75 % × 68 = 0.51 kg → 561, capped at 25 % TDEE = 546.5)
    // BMR = 680 + 1031.25 − 140 − 161 = 1410.25; TDEE = ×1.55 = 2185.89 → 2186
    // raw = 1639.5 → 1640 > floor ceil10(1410.25) = 1420 (no longer floored: the 25 % cap keeps it above)
    // refW = min(68, 68.06) = 68; P = round(149.6) = 150; F = max(round(40.8)=41, 45.6→46) = 46
    // C = (1640 − 600 − 414)/4 = 156.5 → 157; sugar floor(41) = 41; fiber round(22.96) = 23
    name: '7 · female 28y 165cm 68kg moderate, lose auto (34 % fat → fast) → 25 % TDEE cap',
    input: {
      sex: 'female', ageYears: 28, heightCm: 165, weightKg: 68, activityLevel: 'moderate', goal: 'lose_fat', pace: 'auto', bodyFatPct: 34,
    },
    expected: { tdee_kcal: 2186, kcal: 1640, protein_g: 150, carb_g: 157, fat_g: 46, sugar_g: 41, fiber_g: 23, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // auto pace: beginner gain → medium (0.25 % × 65 = 0.1625 kg → +178.75)
    // BMR = 650 + 1156.25 − 95 + 5 = 1716.25; TDEE = ×1.9 = 3260.88 → 3261
    // kcal = round10(3439.75) = 3440; refW 65; P = 117; F = max(39, 95.6→96) = 96
    // C = (3440 − 468 − 864)/4 = 527; sugar floor(86) = 86; fiber round(48.16) = 48
    name: '8 · male 19y 185cm 65kg very active, gain auto (beginner → medium)',
    input: {
      sex: 'male', ageYears: 19, heightCm: 185, weightKg: 65, activityLevel: 'very_active', goal: 'gain_muscle', pace: 'auto', experience: 'beginner',
    },
    expected: { tdee_kcal: 3261, kcal: 3440, protein_g: 117, carb_g: 527, fat_g: 96, sugar_g: 86, fiber_g: 48, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // BMR = 720 + 1050 − 300 + 5 = 1475; TDEE = ×1.375 = 2028.13 → 2028
    // 0.25 % × 72 = 0.18 kg → 198; kcal = round10(1830) = 1830 (floor 1500); refW = min(72, 70.56) = 70.56
    // P = round(155.23) = 155; F = max(round(42.34)=42, 50.8→51) = 51; C = (1830 − 620 − 459)/4 = 187.75 → 188
    // sugar floor(45.75) = 45; fiber round(25.62) = 26
    name: '9 · male 60y 168cm 72kg light, lose slow',
    input: { sex: 'male', ageYears: 60, heightCm: 168, weightKg: 72, activityLevel: 'light', goal: 'lose_fat', pace: 'slow' },
    expected: { tdee_kcal: 2028, kcal: 1830, protein_g: 155, carb_g: 188, fat_g: 51, sugar_g: 45, fiber_g: 26, sodium_mg: 2000 },
    floorApplied: false,
  },
  {
    // BMR = 520 + 987.5 − 165 − 161 = 1181.5; TDEE = ×1.725 = 2038.09 → 2038
    // 0.5 % × 52 = 0.26 kg → +286 (cap 20 % = 407.6); kcal = round10(2324) = 2320; refW 52; P = round(93.6) = 94
    // F = max(31, 64.4→64) = 64; C = (2320 − 376 − 576)/4 = 342; sugar 58; fiber round(32.48) = 32
    name: '10 · female 33y 158cm 52kg active, gain fast',
    input: { sex: 'female', ageYears: 33, heightCm: 158, weightKg: 52, activityLevel: 'active', goal: 'gain_muscle', pace: 'fast' },
    expected: { tdee_kcal: 2038, kcal: 2320, protein_g: 94, carb_g: 342, fat_g: 64, sugar_g: 58, fiber_g: 32, sodium_mg: 2000 },
    floorApplied: false,
  },
];

describe('M1: 10 sample profiles produce the hand-calculated targets', () => {
  it.each(cases)('$name', ({ input, expected, floorApplied }) => {
    const { targets, explanation } = computeTargets(input);
    expect(targets).toEqual(expected);
    expect(explanation.floorApplied).toBe(floorApplied);
    // Safety floor is never violated
    expect(targets.kcal).toBeGreaterThanOrEqual(explanation.floorKcal);
    // Macros never exceed the kcal target by more than rounding (≤ 2 g of carb)
    const macroKcal = targets.protein_g * 4 + targets.carb_g * 4 + targets.fat_g * 9;
    expect(Math.abs(macroKcal - targets.kcal)).toBeLessThanOrEqual(8);
  });

  it('explains the auto choices', () => {
    expect(computeTargets(cases[6]!.input).explanation).toMatchObject({
      resolvedPace: 'fast',
      paceReasons: ['body_fat_high'],
      effectiveDailyDeltaKcal: 1640 - 2186,
      deltaCap: 'tdee_share',
    });
    expect(computeTargets(cases[7]!.input).explanation).toMatchObject({
      resolvedPace: 'medium',
      paceReasons: ['experience_beginner'],
      plannedDailyDeltaKcal: 179,
    });
    expect(computeTargets(cases[4]!.input).explanation).toMatchObject({ floorKcal: 2160, referenceWeightKg: 81 });
  });
});
