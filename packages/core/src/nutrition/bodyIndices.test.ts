import {
  BMI_CUTOFFS,
  WHO_ASIAN_ACTION_POINTS,
  bmiCategory,
  bodyComposition,
  bodyFatCategory,
  bodyMassIndex,
  healthyWeightRange,
  navyBodyFatPct,
  waistHeightBand,
  waistToHeight,
  weightAtBodyFat,
} from './bodyIndices';
import { OBESE_BODY_FAT_PCT } from './calculator';
import { HARD_PACE_MIN_BMI } from './targets';

describe('BMI', () => {
  it('is kg/m² rounded to 0.1', () => {
    // 74 / 1.72² = 74 / 2.9584 = 25.0135…
    expect(bodyMassIndex(74, 172)).toBe(25);
    // 60 / 1.6² = 60 / 2.56 = 23.4375
    expect(bodyMassIndex(60, 160)).toBe(23.4);
    expect(() => bodyMassIndex(0, 170)).toThrow(RangeError);
  });

  it('uses the Asia-Pacific bands by default (18.5 / 23 / 25) and WHO 18.5 / 25 / 30 on request', () => {
    expect(BMI_CUTOFFS.asia_pacific).toEqual({ normal: 18.5, overweight: 23, obese: 25 });
    expect(bmiCategory(18.4)).toBe('underweight');
    expect(bmiCategory(18.5)).toBe('normal');
    expect(bmiCategory(22.9)).toBe('normal');
    expect(bmiCategory(23)).toBe('overweight');
    expect(bmiCategory(24.9)).toBe('overweight');
    expect(bmiCategory(25)).toBe('obese');
    expect(bmiCategory(23.4, 'who')).toBe('normal');
    expect(bmiCategory(25, 'who')).toBe('overweight');
    expect(bmiCategory(30, 'who')).toBe('obese');
  });

  it('classifies the shown (rounded) value: 22.96 shows 23.0 and is overweight', () => {
    // 67.93 / 2.9584 = 22.961…
    const bmi = bodyMassIndex(67.93, 172);
    expect(bmi).toBe(23);
    expect(bmiCategory(bmi)).toBe('overweight');
  });

  it('keeps the WHO 2004 action point 23 the app already uses for "increased risk"', () => {
    expect(WHO_ASIAN_ACTION_POINTS[0]).toBe(HARD_PACE_MIN_BMI);
    expect(WHO_ASIAN_ACTION_POINTS[1]).toBe(27.5);
  });
});

describe('healthyWeightRange', () => {
  it('spans BMI 18.5–22.9 with both ends classifying as normal', () => {
    // 172 cm: 18.5 × 2.9584 = 54.73 → 54.8 · 22.9 × 2.9584 = 67.747 → 67.7
    expect(healthyWeightRange(172)).toEqual({ minKg: 54.8, maxKg: 67.7 });
    // 160 cm: 18.5 × 2.56 = 47.36 → 47.4 · 22.9 × 2.56 = 58.624 → 58.6
    expect(healthyWeightRange(160)).toEqual({ minKg: 47.4, maxKg: 58.6 });
    for (const h of [150, 160, 165, 170, 172, 181, 195]) {
      const { minKg, maxKg } = healthyWeightRange(h);
      expect(bmiCategory(bodyMassIndex(minKg, h))).toBe('normal');
      expect(bmiCategory(bodyMassIndex(maxKg, h))).toBe('normal');
      expect(bmiCategory(bodyMassIndex(maxKg + 0.5, h))).toBe('overweight');
    }
  });

  it('WHO scale tops out at 24.9', () => {
    // 24.9 × 2.56 = 63.744 → 63.7
    expect(healthyWeightRange(160, 'who')).toEqual({ minKg: 47.4, maxKg: 63.7 });
  });
});

describe('navyBodyFatPct (Hodgdon & Beckett, cm)', () => {
  it('men: 172 cm, neck 38, waist 85 → 17.4 %', () => {
    // log10(47) = 1.672098, log10(172) = 2.235528
    // 1.0324 − 0.19077 × 1.672098 + 0.15456 × 2.235528 = 1.058937 → 495 / 1.058937 − 450 = 17.45
    expect(navyBodyFatPct({ sex: 'male', heightCm: 172, neckCm: 38, waistCm: 85 })).toBe(17.4);
  });

  it('women: 160 cm, neck 32, waist 75, hip 98 → 30.3 %', () => {
    // log10(141) = 2.149219, log10(160) = 2.204120
    // 1.29579 − 0.35004 × 2.149219 + 0.221 × 2.204120 = 1.030588 → 495 / 1.030588 − 450 = 30.31
    expect(navyBodyFatPct({ sex: 'female', heightCm: 160, neckCm: 32, waistCm: 75, hipCm: 98 })).toBe(30.3);
  });

  it('ignores the hip for men', () => {
    expect(navyBodyFatPct({ sex: 'male', heightCm: 172, neckCm: 38, waistCm: 85, hipCm: 140 })).toBe(17.4);
  });

  it('returns null for measurements that cannot give a result', () => {
    expect(navyBodyFatPct({ sex: 'male', heightCm: 172, neckCm: 38, waistCm: 38 })).toBeNull();
    expect(navyBodyFatPct({ sex: 'female', heightCm: 160, neckCm: 32, waistCm: 75 })).toBeNull();
    // waist − neck = 1 cm → −90.8 % (outside 2–60)
    expect(navyBodyFatPct({ sex: 'male', heightCm: 172, neckCm: 38, waistCm: 39 })).toBeNull();
    expect(navyBodyFatPct({ sex: 'male', heightCm: 0, neckCm: 38, waistCm: 85 })).toBeNull();
  });
});

describe('bodyFatCategory (ACE)', () => {
  it('men: 6 / 14 / 18 / 25', () => {
    expect(bodyFatCategory(5.9, 'male')).toBe('essential');
    expect(bodyFatCategory(6, 'male')).toBe('athlete');
    expect(bodyFatCategory(14, 'male')).toBe('fitness');
    expect(bodyFatCategory(17.4, 'male')).toBe('fitness');
    expect(bodyFatCategory(18, 'male')).toBe('average');
    expect(bodyFatCategory(25, 'male')).toBe('high');
  });

  it('women: 14 / 21 / 25 / 32', () => {
    expect(bodyFatCategory(13.9, 'female')).toBe('essential');
    expect(bodyFatCategory(14, 'female')).toBe('athlete');
    expect(bodyFatCategory(21, 'female')).toBe('fitness');
    expect(bodyFatCategory(30.3, 'female')).toBe('average');
    expect(bodyFatCategory(32, 'female')).toBe('high');
  });

  it('"high" starts where the TDEE calculator calls body fat obese', () => {
    expect(bodyFatCategory(OBESE_BODY_FAT_PCT.male, 'male')).toBe('high');
    expect(bodyFatCategory(OBESE_BODY_FAT_PCT.female, 'female')).toBe('high');
  });
});

describe('composition and target body fat', () => {
  it('splits weight into lean and fat mass', () => {
    // 74 × 17.4 % = 12.876 kg fat
    expect(bodyComposition(74, 17.4)).toEqual({ leanKg: 61.1, fatKg: 12.9 });
  });

  it('weight at a target body fat keeps the lean mass', () => {
    // 61.1 / 0.85 = 71.88
    expect(weightAtBodyFat(61.1, 15)).toBe(71.9);
    expect(weightAtBodyFat(50, 0)).toBe(50);
    expect(() => weightAtBodyFat(50, 100)).toThrow(RangeError);
  });
});

describe('waist-to-height ratio', () => {
  it('rounds to 0.01 and bands at 0.5 / 0.6', () => {
    // 85 / 172 = 0.4942
    expect(waistToHeight(85, 172)).toBe(0.49);
    expect(waistHeightBand(0.49)).toBe('healthy');
    // 85.5 / 172 = 0.4971 → shows 0.50 → increased
    expect(waistHeightBand(waistToHeight(85.5, 172))).toBe('increased');
    expect(waistHeightBand(0.59)).toBe('increased');
    // 103.2 / 172 = 0.6
    expect(waistHeightBand(waistToHeight(103.2, 172))).toBe('high');
  });
});
