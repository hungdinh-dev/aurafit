/**
 * Body indices calculator (CAL-04, CalcBody mockup): BMI with Asian cut-offs, body-fat % by the
 * US Navy tape method, healthy weight range, waist-to-height ratio, weight at a target body fat.
 * Adults only; every value is an estimate, not a diagnosis. Pure functions, no I/O.
 */
import { bmiOf } from './targets';
import type { Sex } from './types';

const round1 = (x: number): number => Math.round(x * 10) / 10;
const round2 = (x: number): number => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------------------------
// BMI

export type BmiScale = 'asia_pacific' | 'who';
export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';
export const BMI_CATEGORIES: readonly BmiCategory[] = ['underweight', 'normal', 'overweight', 'obese'];

/**
 * Lower bound of each category (BMI ≥ bound).
 * - `asia_pacific`: WHO Western Pacific Region / IASO / IOTF, "The Asia-Pacific perspective:
 *   redefining obesity and its treatment" (2000) – < 18.5 underweight, 18.5–22.9 normal,
 *   23–24.9 overweight ("at risk"), ≥ 25 obese. The scale the app shows (users are Vietnamese).
 * - `who`: WHO international classification (WHO TRS 894, 2000) – 18.5 / 25 / 30.
 * The WHO expert consultation for Asian populations (Lancet 2004;363:157–63) kept the WHO
 * classification but added public-health action points ({@link WHO_ASIAN_ACTION_POINTS}); 23 is
 * also what the app uses for "increased risk" (`HARD_PACE_MIN_BMI`, `resolvePace`).
 */
export const BMI_CUTOFFS: Readonly<Record<BmiScale, Readonly<Record<Exclude<BmiCategory, 'underweight'>, number>>>> = {
  asia_pacific: { normal: 18.5, overweight: 23, obese: 25 },
  who: { normal: 18.5, overweight: 25, obese: 30 },
};

/** WHO expert consultation 2004: 23 = increased risk, 27.5 = high risk (then 32.5, 37.5). */
export const WHO_ASIAN_ACTION_POINTS = [23, 27.5, 32.5, 37.5] as const;

/** BMI = kg / m², rounded to 0.1 (the value shown and classified). */
export function bodyMassIndex(weightKg: number, heightCm: number): number {
  if (!(weightKg > 0) || !(heightCm > 0)) throw new RangeError('weight_and_height_must_be_positive');
  return round1(bmiOf(weightKg, heightCm));
}

/**
 * Category of a BMI. Classify the rounded value from {@link bodyMassIndex} so the label always
 * matches the number on screen (22.96 shows "23.0" and is overweight on the Asian scale).
 */
export function bmiCategory(bmi: number, scale: BmiScale = 'asia_pacific'): BmiCategory {
  const c = BMI_CUTOFFS[scale];
  if (bmi >= c.obese) return 'obese';
  if (bmi >= c.overweight) return 'overweight';
  if (bmi >= c.normal) return 'normal';
  return 'underweight';
}

/**
 * Weight range whose BMI (rounded to 0.1) is "normal" on the scale: from 18.5 × m² rounded up to
 * the top of the normal band (22.9 Asian / 24.9 WHO) × m² rounded down, so both ends classify as
 * normal.
 */
export function healthyWeightRange(heightCm: number, scale: BmiScale = 'asia_pacific'): { minKg: number; maxKg: number } {
  if (!(heightCm > 0)) throw new RangeError('height_must_be_positive');
  const m2 = (heightCm / 100) ** 2;
  const c = BMI_CUTOFFS[scale];
  // Tiny epsilon: 18.5 × 1.7² = 53.465 must not become 53.47 → 53.5 by float noise (and vice versa).
  return {
    minKg: Math.ceil(c.normal * m2 * 10 - 1e-9) / 10,
    maxKg: Math.floor((c.overweight - 0.1) * m2 * 10 + 1e-9) / 10,
  };
}

// ---------------------------------------------------------------------------------------------
// Body fat – US Navy circumference method

export interface NavyInput {
  sex: Sex;
  heightCm: number;
  neckCm: number;
  waistCm: number;
  /** Required for women; ignored for men. */
  hipCm?: number | null;
}

/** Results outside this band mean the tape measurements are off (the formula is not valid there). */
export const NAVY_PLAUSIBLE_PCT = { min: 2, max: 60 } as const;

/**
 * Body fat % by the US Navy tape method (Hodgdon & Beckett, Naval Health Research Center reports
 * 84-11 and 84-29, 1984), metric form (all values in cm):
 *   men:   495 / (1.0324 − 0.19077 · log10(waist − neck) + 0.15456 · log10(height)) − 450
 *   women: 495 / (1.29579 − 0.35004 · log10(waist + hip − neck) + 0.22100 · log10(height)) − 450
 * (495 / density − 450 is the Siri equation.) Men: waist at the navel; women: waist at the
 * narrowest point, hip at the widest. Typical error vs. DEXA ≈ ±3–4 percentage points.
 * Returns the value rounded to 0.1, or `null` when the measurements cannot give a result
 * (waist (+ hip) not above the neck, missing hip for women, or a result outside 2–60 %).
 */
export function navyBodyFatPct(input: NavyInput): number | null {
  const { sex, heightCm, neckCm, waistCm } = input;
  if (!(heightCm > 0) || !(neckCm > 0) || !(waistCm > 0)) return null;
  let pct: number;
  if (sex === 'male') {
    const girth = waistCm - neckCm;
    if (girth <= 0) return null;
    pct = 495 / (1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    const hip = input.hipCm;
    if (hip == null || !(hip > 0)) return null;
    const girth = waistCm + hip - neckCm;
    if (girth <= 0) return null;
    pct = 495 / (1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm)) - 450;
  }
  if (!Number.isFinite(pct) || pct < NAVY_PLAUSIBLE_PCT.min || pct > NAVY_PLAUSIBLE_PCT.max) return null;
  return round1(pct);
}

export type BodyFatCategory = 'essential' | 'athlete' | 'fitness' | 'average' | 'high';
export const BODY_FAT_CATEGORIES: readonly BodyFatCategory[] = ['essential', 'athlete', 'fitness', 'average', 'high'];

/**
 * Lower bounds of the American Council on Exercise (ACE) body-fat chart: essential fat 2–5 % men /
 * 10–13 % women, athletes 6–13 / 14–20, fitness 14–17 / 21–24, average 18–24 / 25–31, obese ≥ 25 /
 * ≥ 32 (called "high" in the app – the same cut-offs as `OBESE_BODY_FAT_PCT`).
 */
export const ACE_BODY_FAT_FLOORS: Readonly<Record<Sex, Readonly<Record<Exclude<BodyFatCategory, 'essential'>, number>>>> = {
  male: { athlete: 6, fitness: 14, average: 18, high: 25 },
  female: { athlete: 14, fitness: 21, average: 25, high: 32 },
};

export function bodyFatCategory(pct: number, sex: Sex): BodyFatCategory {
  const f = ACE_BODY_FAT_FLOORS[sex];
  if (pct >= f.high) return 'high';
  if (pct >= f.average) return 'average';
  if (pct >= f.fitness) return 'fitness';
  if (pct >= f.athlete) return 'athlete';
  return 'essential';
}

/** Lean and fat mass (kg, 0.1) for a weight and body-fat %. */
export function bodyComposition(weightKg: number, bodyFatPct: number): { leanKg: number; fatKg: number } {
  const fat = (weightKg * bodyFatPct) / 100;
  return { leanKg: round1(weightKg - fat), fatKg: round1(fat) };
}

/**
 * Weight at a target body fat keeping today's lean mass: lean / (1 − target %). A planning
 * figure – some lean mass is usually lost with the fat.
 */
export function weightAtBodyFat(leanKg: number, targetPct: number): number {
  if (!(leanKg > 0) || !(targetPct >= 0) || targetPct >= 100) throw new RangeError('invalid_lean_or_target');
  return round1(leanKg / (1 - targetPct / 100));
}

/** Target body-fat stepper range (CalcBody mockup). */
export const TARGET_BODY_FAT_RANGE = { min: 8, max: 35, step: 1 } as const;

// ---------------------------------------------------------------------------------------------
// Waist-to-height ratio

export type WaistHeightBand = 'healthy' | 'increased' | 'high';

/**
 * Waist ÷ height, rounded to 0.01. Boundaries (Ashwell & Gibson, BMJ Open 2016; NICE obesity
 * guideline, 2022 update): < 0.5 healthy ("keep your waist to less than half your height"),
 * 0.5–0.59 increased risk, ≥ 0.6 high risk. Same for both sexes and across ethnic groups.
 */
export function waistToHeight(waistCm: number, heightCm: number): number {
  if (!(waistCm > 0) || !(heightCm > 0)) throw new RangeError('waist_and_height_must_be_positive');
  return round2(waistCm / heightCm);
}

/** Band of a rounded ratio from {@link waistToHeight} (the label matches the shown number). */
export function waistHeightBand(ratio: number): WaistHeightBand {
  if (ratio >= 0.6) return 'high';
  if (ratio >= 0.5) return 'increased';
  return 'healthy';
}
