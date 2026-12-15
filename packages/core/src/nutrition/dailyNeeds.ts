/**
 * Daily needs calculator (CAL-05, CalcWater mockup): water, protein and fiber per day. Every
 * base figure is the app's own rule, so the calculator never disagrees with the Today screen or
 * the daily targets:
 * - water: `health.waterTargetMl` (35 ml/kg → drinks, rounded to 50 ml, kept within 1.5–4 L) plus
 *   exercise and hot weather;
 * - protein: `PROTEIN_G_PER_KG` of the goal on the reference weight (capped at BMI 25);
 * - fiber: `fiberTargetG` (14 g per 1,000 kcal).
 * Pure functions, no I/O.
 */
import { waterTargetMl } from '../health/water';

import { PROTEIN_MEALS } from './plan';
import { PROTEIN_G_PER_KG, referenceWeightKg } from './targets';
import type { GoalType } from './types';

// ---------------------------------------------------------------------------------------------
// Water

export type Climate = 'normal' | 'hot' | 'very_hot';
export const CLIMATES: readonly Climate[] = ['normal', 'hot', 'very_hot'];

/**
 * Extra drinks per hour of exercise. ACSM position stand "Exercise and fluid replacement" (Sawka et
 * al., MSSE 2007): sweat losses are commonly 0.5–2 L/h; drink to keep losses under 2 % of body
 * weight and replace ~1.25–1.5 L per kg lost afterwards, without drinking more than is lost. A
 * fixed 500 ml/h is the low end – the same 500 ml the app adds on a training day of about an hour.
 */
export const EXERCISE_ML_PER_HOUR = 500;
/** Exercise hours the calculator accepts (stepper: 0–4 h by 30 min). */
export const EXERCISE_HOURS_RANGE = { min: 0, max: 4, step: 0.5 } as const;
/**
 * Extra drinks for heat: > 30 °C or a lot of sweating +500 ml, outdoor work in heat +1,000 ml
 * (mockup values; EFSA 2010 adequate intakes assume moderate temperature and activity).
 */
export const CLIMATE_EXTRA_ML: Readonly<Record<Climate, number>> = { normal: 0, hot: 500, very_hot: 1000 };
/** Glass size for the "≈ n cốc" line (the app's 1-tap glass). */
export const GLASS_ML = 250;

export interface WaterNeed {
  /** `health.waterTargetMl` for the weight (the Today screen's rest-day target). */
  baseMl: number;
  exerciseMl: number;
  climateMl: number;
  totalMl: number;
  /** Glasses of 250 ml, rounded up. */
  glasses: number;
}

/**
 * Drinks per day = app base (35 ml/kg, 1.5–4 L) + 500 ml per exercise hour + heat. For reference,
 * EFSA (2010) adequate total water intake is 2.0 L women / 2.5 L men including food water, of which
 * ~70–80 % comes from drinks; the base sits at or above that for most adults.
 */
export function waterNeed(input: { weightKg: number; exerciseHours?: number; climate?: Climate }): WaterNeed {
  const hours = Math.min(EXERCISE_HOURS_RANGE.max, Math.max(0, input.exerciseHours ?? 0));
  const baseMl = waterTargetMl({ weightKg: input.weightKg });
  const exerciseMl = Math.round(EXERCISE_ML_PER_HOUR * hours);
  const climateMl = CLIMATE_EXTRA_ML[input.climate ?? 'normal'];
  const totalMl = baseMl + exerciseMl + climateMl;
  return { baseMl, exerciseMl, climateMl, totalMl, glasses: Math.ceil(totalMl / GLASS_ML) };
}

// ---------------------------------------------------------------------------------------------
// Protein

/** Goals the protein tab offers (recomp eats like fat loss: same 2.2 g/kg). */
export type ProteinGoal = 'maintain' | 'lose_fat' | 'gain_muscle';
export const PROTEIN_GOALS: readonly ProteinGoal[] = ['maintain', 'lose_fat', 'gain_muscle'];

/**
 * Ranges shown per goal (g per kg reference weight). The suggestion is always the app's value
 * (`PROTEIN_G_PER_KG`), which lies inside its range:
 * - maintain 1.2–1.6 (ACSM / AND / Dietitians of Canada 2016: 1.2–2.0 for active adults;
 *   Morton et al. 2018: gains plateau ≈ 1.6) → app 1.6;
 * - fat loss 1.8–2.2 (Helms et al. 2014: 2.3–3.1 g/kg lean mass in a deficit) → app 2.2;
 * - muscle gain 1.6–2.2 (Morton et al. 2018: 1.6, upper 95 % CI 2.2) → app 1.8.
 */
export const PROTEIN_RANGE_G_PER_KG: Readonly<Record<ProteinGoal, { low: number; high: number }>> = {
  maintain: { low: 1.2, high: 1.6 },
  lose_fat: { low: 1.8, high: 2.2 },
  gain_muscle: { low: 1.6, high: 2.2 },
};

export function proteinGoalOf(goal: GoalType): ProteinGoal {
  return goal === 'recomp' ? 'lose_fat' : goal;
}

export interface ProteinNeed {
  /** Weight the g/kg apply to: the weight, capped at BMI 25 when the height is known. */
  referenceWeightKg: number;
  /** The reference weight is below the body weight (BMI > 25). */
  capped: boolean;
  lowG: number;
  highG: number;
  gPerKg: { low: number; high: number; suggested: number };
  suggestedG: number;
  /** Suggestion over 4 meals (`PROTEIN_MEALS`, like the detailed plan). */
  perMealG: number;
}

export function proteinNeed(input: { weightKg: number; heightCm?: number | null; goal: ProteinGoal }): ProteinNeed {
  if (!(input.weightKg > 0)) throw new RangeError('weight_must_be_positive');
  const ref =
    input.heightCm != null && input.heightCm > 0 ? referenceWeightKg(input.weightKg, input.heightCm) : input.weightKg;
  const range = PROTEIN_RANGE_G_PER_KG[input.goal];
  const suggested = PROTEIN_G_PER_KG[input.goal];
  const suggestedG = Math.round(ref * suggested);
  return {
    referenceWeightKg: Math.round(ref * 10) / 10,
    capped: ref < input.weightKg,
    lowG: Math.round(ref * range.low),
    highG: Math.round(ref * range.high),
    gPerKg: { ...range, suggested },
    suggestedG,
    perMealG: Math.round(suggestedG / PROTEIN_MEALS),
  };
}

// Fiber: `fiberTargetG(kcal)` in targets.ts – 14 g per 1,000 kcal (IOM Dietary Reference Intakes
// 2005). WHO / EFSA's 25 g/day adult minimum is met from ~1,800 kcal.
