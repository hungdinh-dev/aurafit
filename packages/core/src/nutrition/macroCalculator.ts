/**
 * Macro calculator (CAL-03, CalcMacro mockup): splits a kcal figure into protein / fat / carb with
 * a preset or custom protein g/kg and fat share, then per meal. Uses the app's own rules from
 * targets.ts – protein per goal, fat ≥ 0.6 g/kg, 25 % default fat share, the reference weight
 * capped at BMI 25 – so the "Nhiều protein" preset gives the same grams as the daily targets for
 * fat loss (a test checks it against `splitMacros`). Pure functions, no I/O.
 */
import { FAT_DEFAULT_SHARE, FAT_MIN_G_PER_KG, PROTEIN_G_PER_KG } from './targets';
import type { GoalType } from './types';

/** Atwater factors (kcal per gram). */
export const KCAL_PER_G = { protein: 4, carb: 4, fat: 9 } as const;

export type MacroPresetId = 'balanced' | 'high_protein' | 'low_carb' | 'keto' | 'custom';
export const MACRO_PRESET_IDS: readonly MacroPresetId[] = ['balanced', 'high_protein', 'low_carb', 'keto', 'custom'];

export interface MacroPreset {
  proteinGPerKg: number;
  /** Fat share of kcal (0–1); `null` = keto: fat fills what protein and the fixed carbs leave. */
  fatShare: number | null;
}

/**
 * Keto: carbs held at 30 g/day, well under the ~50 g/day usually given as the ketogenic ceiling
 * (Westman et al., Am J Clin Nutr 2007; Feinman et al., Nutrition 2015: < 50 g/day).
 */
export const KETO_CARB_G = 30;
export const KETO_CARB_MAX_G = 50;

/**
 * Presets of the mockup. Protein of "Cân bằng" and "Nhiều protein" are the app's maintain and fat
 * loss values (`PROTEIN_G_PER_KG`); "Nhiều protein" also keeps the default 25 % fat share.
 * Fat shares other than keto stay within 20–50 % (IOM AMDR 20–35 %; low-carb goes above).
 */
export const MACRO_PRESETS: Readonly<Record<Exclude<MacroPresetId, 'custom'>, MacroPreset>> = {
  balanced: { proteinGPerKg: PROTEIN_G_PER_KG.maintain, fatShare: 0.3 },
  high_protein: { proteinGPerKg: PROTEIN_G_PER_KG.lose_fat, fatShare: FAT_DEFAULT_SHARE },
  low_carb: { proteinGPerKg: 2.0, fatShare: 0.45 },
  keto: { proteinGPerKg: PROTEIN_G_PER_KG.maintain, fatShare: null },
};

/** Input limits of the calculator. */
export const MACRO_LIMITS = {
  kcal: { min: 1200, max: 4000, step: 50 },
  proteinGPerKg: { min: 1.2, max: 2.6, step: 0.1 },
  fatShare: { min: 0.2, max: 0.5, step: 0.05 },
  meals: [3, 4, 5] as const,
} as const;

/**
 * Starting split for a goal – the same numbers the daily targets use: protein `PROTEIN_G_PER_KG`
 * of the goal, fat 25 %. Returns the matching preset id, or `custom` when none matches.
 */
export function macroDefaultsForGoal(goal: GoalType): { preset: MacroPresetId; proteinGPerKg: number; fatShare: number } {
  const proteinGPerKg = PROTEIN_G_PER_KG[goal];
  const fatShare = FAT_DEFAULT_SHARE;
  return { preset: matchingPreset(proteinGPerKg, fatShare), proteinGPerKg, fatShare };
}

/** Preset with exactly these values (never keto), or `custom`. */
export function matchingPreset(proteinGPerKg: number, fatShare: number): MacroPresetId {
  for (const id of ['balanced', 'high_protein', 'low_carb'] as const) {
    const p = MACRO_PRESETS[id];
    if (Math.abs(p.proteinGPerKg - proteinGPerKg) < 1e-6 && Math.abs((p.fatShare ?? -1) - fatShare) < 1e-6) return id;
  }
  return 'custom';
}

export interface MacroCalcInput {
  kcal: number;
  /** Weight the g/kg values scale with (`referenceWeightKg`: capped at BMI 25). */
  referenceWeightKg: number;
  proteinGPerKg: number;
  /** Fat share of kcal; `null` = keto. */
  fatShare: number | null;
}

export interface MacroCalcResult {
  protein_g: number;
  carb_g: number;
  fat_g: number;
  /** 0.6 g/kg × reference weight. */
  fatMinG: number;
  /** Fat was raised to its minimum (the share alone gave less). */
  fatAtMinimum: boolean;
  /** kcal do not cover protein + minimum fat (+ keto carbs): carbs (or keto fat) were cut short. */
  short: boolean;
  /** kcal from each macro, and the shares of their sum (whole %, adding up to 100). */
  kcal: { protein: number; carb: number; fat: number; total: number };
  pct: { protein: number; carb: number; fat: number };
}

/**
 * protein = ref weight × g/kg; fat = max(0.6 g/kg, share × kcal ÷ 9); carb = what is left ÷ 4
 * (never below 0). Keto: carb = 30 g, fat = what is left ÷ 9. Unlike `splitMacros` nothing is
 * trimmed silently – `short` tells the screen to warn instead.
 */
export function calculateMacros(input: MacroCalcInput): MacroCalcResult {
  const { kcal, referenceWeightKg: w } = input;
  if (!(kcal > 0) || !(w > 0)) throw new RangeError('kcal_and_weight_must_be_positive');
  const protein = Math.round(w * input.proteinGPerKg);
  const fatMin = Math.round(w * FAT_MIN_G_PER_KG);
  let fat: number;
  let carb: number;
  let short: boolean;
  let fatAtMinimum = false;
  if (input.fatShare == null) {
    carb = KETO_CARB_G;
    const room = kcal - protein * KCAL_PER_G.protein - carb * KCAL_PER_G.carb;
    fat = Math.max(0, Math.round(room / KCAL_PER_G.fat));
    short = fat < fatMin;
  } else {
    const byShare = Math.round((kcal * input.fatShare) / KCAL_PER_G.fat);
    fat = Math.max(fatMin, byShare);
    fatAtMinimum = fatMin > byShare;
    const room = kcal - protein * KCAL_PER_G.protein - fat * KCAL_PER_G.fat;
    carb = Math.max(0, Math.round(room / KCAL_PER_G.carb));
    short = room < 0;
  }
  const k = {
    protein: protein * KCAL_PER_G.protein,
    carb: carb * KCAL_PER_G.carb,
    fat: fat * KCAL_PER_G.fat,
  };
  const total = k.protein + k.carb + k.fat;
  const share = (x: number) => (total > 0 ? Math.round((x / total) * 100) : 0);
  const pProtein = share(k.protein);
  const pFat = share(k.fat);
  return {
    protein_g: protein,
    carb_g: carb,
    fat_g: fat,
    fatMinG: fatMin,
    fatAtMinimum,
    short,
    kcal: { ...k, total },
    pct: { protein: pProtein, fat: pFat, carb: total > 0 ? Math.max(0, 100 - pProtein - pFat) : 0 },
  };
}

/** Even split over `meals` meals, each value rounded. */
export function perMeal(
  day: { kcal: number; protein_g: number; carb_g: number; fat_g: number },
  meals: number,
): { kcal: number; protein_g: number; carb_g: number; fat_g: number } {
  if (!(meals >= 1)) throw new RangeError('meals_must_be_positive');
  return {
    kcal: Math.round(day.kcal / meals),
    protein_g: Math.round(day.protein_g / meals),
    carb_g: Math.round(day.carb_g / meals),
    fat_g: Math.round(day.fat_g / meals),
  };
}
