/**
 * Input handling of the macro (CAL-03), body index (CAL-04) and daily needs (CAL-05) calculators:
 * example values, profile prefill, limits and the numbers each screen shows. Every formula lives in
 * `@aurafit/core` (`nutrition.calculateMacros`, `bodyMassIndex`, `navyBodyFatPct`, `waterNeed`…).
 */
import { nutrition } from '@aurafit/core';

import { EXAMPLE_INPUTS, LIMITS, computeTdeeResult, resolveInputs, type TdeeInputs } from './tdee';
import type { CurrentTargets } from './useTdeePrefill';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** What the calculators read from the profile (`useTdeePrefill`). */
export type CalculatorContext = {
  prefill: Partial<TdeeInputs>;
  currentTargets: CurrentTargets | null;
  goalType: nutrition.GoalType | null;
};

/**
 * Height for the protein / fat reference weight (capped at BMI 25): the profile height only – with
 * an example height a signed-out user's weight would be capped by someone else's height.
 */
export function knownHeight(ctx: CalculatorContext): number | null {
  return ctx.prefill.heightCm ?? null;
}

/** Profile weight, else the example (74 kg). */
export function startWeight(ctx: CalculatorContext): number {
  return ctx.prefill.weightKg ?? EXAMPLE_INPUTS.weightKg;
}

/** Goal to start from: the stored one, else the example goal (fat loss). */
export function startGoal(ctx: CalculatorContext): nutrition.GoalType {
  return ctx.goalType ?? ctx.prefill.goal ?? EXAMPLE_INPUTS.goal;
}

/**
 * kcal to start from: today's target row, else what the TDEE calculator gives for the profile /
 * example (its default goal and pace), within the macro calculator's range.
 */
export function startKcal(ctx: CalculatorContext): number {
  const L = nutrition.MACRO_LIMITS.kcal;
  const kcal = ctx.currentTargets?.kcal ?? computeTdeeResult(resolveInputs({}, ctx.prefill)).selected.targets.kcal;
  return clamp(roundTo(kcal, 10), L.min, L.max);
}

/** TDEE to compare against: the target row's (adaptive) TDEE, else the formula's. */
export function referenceTdee(ctx: CalculatorContext): number {
  if (ctx.currentTargets?.tdeeKcal != null) return ctx.currentTargets.tdeeKcal;
  return computeTdeeResult(resolveInputs({}, ctx.prefill)).energy.tdeeKcal;
}

// ---------------------------------------------------------------------------------------------
// Macro (CalcMacro)

export type MacroInputs = {
  kcal: number;
  weightKg: number;
  preset: nutrition.MacroPresetId;
  proteinGPerKg: number;
  /** Fat share of kcal; ignored for keto. */
  fatShare: number;
  meals: (typeof nutrition.MACRO_LIMITS.meals)[number];
  unit: 'g' | 'pct';
};

/** Start: today's kcal, the profile weight and the goal's own split (`macroDefaultsForGoal`). */
export function defaultMacroInputs(ctx: CalculatorContext): MacroInputs {
  const d = nutrition.macroDefaultsForGoal(startGoal(ctx));
  return {
    kcal: startKcal(ctx),
    weightKg: startWeight(ctx),
    preset: d.preset,
    proteinGPerKg: d.proteinGPerKg,
    fatShare: d.fatShare,
    meals: 3,
    unit: 'g',
  };
}

/** Values a preset chip sets ("Tuỳ chỉnh" keeps the current ones). */
export function applyPreset(inputs: MacroInputs, preset: nutrition.MacroPresetId): MacroInputs {
  if (preset === 'custom') return { ...inputs, preset };
  const p = nutrition.MACRO_PRESETS[preset];
  return { ...inputs, preset, proteinGPerKg: p.proteinGPerKg, fatShare: p.fatShare ?? inputs.fatShare };
}

/**
 * Moving protein or fat leaves the preset: keto stays keto when protein moves (its carbs are fixed);
 * otherwise the preset whose values now match, or "Tuỳ chỉnh".
 */
export function withProtein(inputs: MacroInputs, proteinGPerKg: number): MacroInputs {
  const L = nutrition.MACRO_LIMITS.proteinGPerKg;
  const g = Math.round(clamp(proteinGPerKg, L.min, L.max) * 10) / 10;
  const preset = inputs.preset === 'keto' ? 'keto' : nutrition.matchingPreset(g, inputs.fatShare);
  return { ...inputs, proteinGPerKg: g, preset };
}

export function withFatShare(inputs: MacroInputs, fatShare: number): MacroInputs {
  const L = nutrition.MACRO_LIMITS.fatShare;
  const share = Math.round(clamp(fatShare, L.min, L.max) * 100) / 100;
  return { ...inputs, fatShare: share, preset: nutrition.matchingPreset(inputs.proteinGPerKg, share) };
}

export type MacroView = {
  referenceWeightKg: number;
  result: nutrition.MacroCalcResult;
  meal: ReturnType<typeof nutrition.perMeal>;
  keto: boolean;
};

export function computeMacroView(inputs: MacroInputs, heightCm: number | null): MacroView {
  const ref = heightCm != null ? nutrition.referenceWeightKg(inputs.weightKg, heightCm) : inputs.weightKg;
  const keto = inputs.preset === 'keto';
  const result = nutrition.calculateMacros({
    kcal: inputs.kcal,
    referenceWeightKg: ref,
    proteinGPerKg: inputs.proteinGPerKg,
    fatShare: keto ? null : inputs.fatShare,
  });
  return {
    referenceWeightKg: Math.round(ref * 10) / 10,
    result,
    keto,
    meal: nutrition.perMeal(
      { kcal: inputs.kcal, protein_g: result.protein_g, carb_g: result.carb_g, fat_g: result.fat_g },
      inputs.meals,
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Body indices (CalcBody)

export type BodyTab = 'bmi' | 'bodyfat' | 'ideal';
export const BODY_TABS: readonly BodyTab[] = ['bmi', 'bodyfat', 'ideal'];

export type BodyInputs = {
  sex: nutrition.Sex;
  heightCm: number;
  weightKg: number;
  neckCm: number;
  waistCm: number;
  hipCm: number;
  targetBodyFatPct: number;
};

export const BODY_LIMITS = {
  height: LIMITS.height,
  weight: LIMITS.weight,
  neck: { min: 20, max: 70, step: 0.5 },
  waist: { min: 40, max: 180, step: 0.5 },
  hip: { min: 50, max: 180, step: 0.5 },
  targetBodyFat: nutrition.TARGET_BODY_FAT_RANGE,
} as const;

/** Tape values of the CalcBody mockup when nothing is stored (per sex). */
export const EXAMPLE_TAPE: Readonly<Record<nutrition.Sex, { neckCm: number; waistCm: number; hipCm: number; targetBodyFatPct: number }>> = {
  male: { neckCm: 38, waistCm: 85, hipCm: 98, targetBodyFatPct: 15 },
  female: { neckCm: 32, waistCm: 75, hipCm: 98, targetBodyFatPct: 22 },
};

/**
 * Example ← profile (sex, height, latest weight, latest waist) ← the user's edits. Neck / hip have
 * no stored value; they follow the sex until edited.
 */
export function resolveBodyInputs(
  edits: Partial<BodyInputs>,
  prefill: Partial<TdeeInputs>,
  latestWaistCm: number | null,
): BodyInputs {
  const sex = edits.sex ?? prefill.sex ?? EXAMPLE_INPUTS.sex;
  const tape = EXAMPLE_TAPE[sex];
  const w = BODY_LIMITS.waist;
  const waist =
    latestWaistCm != null && Number.isFinite(latestWaistCm) ? clamp(roundTo(latestWaistCm, w.step), w.min, w.max) : tape.waistCm;
  return {
    sex,
    heightCm: prefill.heightCm ?? EXAMPLE_INPUTS.heightCm,
    weightKg: prefill.weightKg ?? EXAMPLE_INPUTS.weightKg,
    neckCm: tape.neckCm,
    waistCm: waist,
    hipCm: tape.hipCm,
    targetBodyFatPct: tape.targetBodyFatPct,
    ...edits,
  };
}

/** Scale of the BMI bar (CalcBody mockup: 15–32, ticks at 18.5 / 23 / 25). */
export const BMI_GAUGE = { min: 15, max: 32 } as const;

/** 0–1 position of a BMI on the bar (clamped). */
export function bmiGaugePosition(bmi: number): number {
  return (clamp(bmi, BMI_GAUGE.min, BMI_GAUGE.max) - BMI_GAUGE.min) / (BMI_GAUGE.max - BMI_GAUGE.min);
}

/** Bar segments (flex = width in BMI units) for the Asian bands, underweight → obese. */
export function bmiGaugeSegments(): { category: nutrition.BmiCategory; flex: number }[] {
  const c = nutrition.BMI_CUTOFFS.asia_pacific;
  return [
    { category: 'underweight', flex: c.normal - BMI_GAUGE.min },
    { category: 'normal', flex: c.overweight - c.normal },
    { category: 'overweight', flex: c.obese - c.overweight },
    { category: 'obese', flex: BMI_GAUGE.max - c.obese },
  ];
}

export type BodyView = {
  bmi: number;
  category: nutrition.BmiCategory;
  range: { minKg: number; maxKg: number };
  /** Where the weight is against the healthy range (kg, 0.1). */
  rangeStatus: { side: 'inside' | 'above' | 'below'; kg: number };
  /** `null`: the tape values cannot give a result. */
  bodyFatPct: number | null;
  bodyFatCategory: nutrition.BodyFatCategory | null;
  composition: { leanKg: number; fatKg: number } | null;
  whtr: number;
  whtrBand: nutrition.WaistHeightBand;
  /** Weight at the target body fat keeping today's lean mass (needs a body-fat result). */
  weightAtTarget: number | null;
};

export function computeBodyView(inputs: BodyInputs): BodyView {
  const bmi = nutrition.bodyMassIndex(inputs.weightKg, inputs.heightCm);
  const range = nutrition.healthyWeightRange(inputs.heightCm);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const rangeStatus =
    inputs.weightKg > range.maxKg
      ? { side: 'above' as const, kg: r1(inputs.weightKg - range.maxKg) }
      : inputs.weightKg < range.minKg
        ? { side: 'below' as const, kg: r1(range.minKg - inputs.weightKg) }
        : { side: 'inside' as const, kg: 0 };
  const bodyFatPct = nutrition.navyBodyFatPct({
    sex: inputs.sex,
    heightCm: inputs.heightCm,
    neckCm: inputs.neckCm,
    waistCm: inputs.waistCm,
    hipCm: inputs.hipCm,
  });
  const composition = bodyFatPct != null ? nutrition.bodyComposition(inputs.weightKg, bodyFatPct) : null;
  const whtr = nutrition.waistToHeight(inputs.waistCm, inputs.heightCm);
  return {
    bmi,
    category: nutrition.bmiCategory(bmi),
    range,
    rangeStatus,
    bodyFatPct,
    bodyFatCategory: bodyFatPct != null ? nutrition.bodyFatCategory(bodyFatPct, inputs.sex) : null,
    composition,
    whtr,
    whtrBand: nutrition.waistHeightBand(whtr),
    weightAtTarget: composition ? nutrition.weightAtBodyFat(composition.leanKg, inputs.targetBodyFatPct) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Daily needs (CalcWater)

export type NeedsTab = 'water' | 'protein' | 'fiber';
export const NEEDS_TABS: readonly NeedsTab[] = ['water', 'protein', 'fiber'];

export type NeedsInputs = {
  weightKg: number;
  kcal: number;
  exerciseHours: number;
  climate: nutrition.Climate;
  goal: nutrition.ProteinGoal;
};

export function defaultNeedsInputs(ctx: CalculatorContext): NeedsInputs {
  return {
    weightKg: startWeight(ctx),
    kcal: startKcal(ctx),
    // 0 h: the result then equals the Today screen's rest-day target.
    exerciseHours: 0,
    climate: 'normal',
    goal: nutrition.proteinGoalOf(startGoal(ctx)),
  };
}

export type NeedsView = {
  water: nutrition.WaterNeed;
  protein: nutrition.ProteinNeed;
  fiberG: number;
};

export function computeNeedsView(inputs: NeedsInputs, heightCm: number | null): NeedsView {
  return {
    water: nutrition.waterNeed({ weightKg: inputs.weightKg, exerciseHours: inputs.exerciseHours, climate: inputs.climate }),
    protein: nutrition.proteinNeed({ weightKg: inputs.weightKg, heightCm, goal: inputs.goal }),
    fiberG: nutrition.fiberTargetG(inputs.kcal),
  };
}

/**
 * About 30 g of protein (CalcWater mockup), per the Vietnamese food composition table (Viện Dinh
 * dưỡng 2007) / USDA: tilapia 19.7 g · 100 kcal per 100 g raw; chicken breast, cooked, skinless
 * 31 g · 165 kcal; tofu 10.9 g · 95 kcal; egg (50 g) ≈ 6.3 g · 72 kcal. Rounded; cooking changes it.
 */
export const PROTEIN_FOODS = [
  { id: 'tilapia', kcal: 145 },
  { id: 'chicken', kcal: 165 },
  { id: 'tofu', kcal: 265 },
  { id: 'eggs', kcal: 360 },
] as const;
/** kcal at which a food's bar is full. */
export const PROTEIN_FOOD_BAR_MAX_KCAL = 400;

/** Fiber examples (grams of fiber per portion), same sources. */
export const FIBER_FOODS = ['guava', 'blackBeans', 'sweetPotato', 'waterSpinach', 'oats'] as const;

// ---------------------------------------------------------------------------------------------
// Hub lines (ToolsHub "TDEE của bạn: …" style values)

export type HubValues = {
  body: { bmi: number; category: nutrition.BmiCategory; bodyFatPct: number | null };
  macro: { kcal: number; protein_g: number; carb_g: number; fat_g: number };
  needs: { waterMl: number; proteinG: number; fiberG: number };
};

/** Values under each calculator on the hub, from a complete profile (pure). */
export function hubValues(ctx: CalculatorContext & { inputs: TdeeInputs }): HubValues {
  const { inputs } = ctx;
  const kcal = startKcal(ctx);
  const macro =
    ctx.currentTargets ??
    (() => {
      const view = computeMacroView({ ...defaultMacroInputs(ctx), kcal }, knownHeight(ctx));
      return { kcal, protein_g: view.result.protein_g, carb_g: view.result.carb_g, fat_g: view.result.fat_g };
    })();
  const needs = computeNeedsView({ ...defaultNeedsInputs(ctx), kcal }, knownHeight(ctx));
  const bmi = nutrition.bodyMassIndex(inputs.weightKg, inputs.heightCm);
  return {
    body: { bmi, category: nutrition.bmiCategory(bmi), bodyFatPct: inputs.knowsBodyFat ? inputs.bodyFatPct : null },
    macro: { kcal: macro.kcal, protein_g: macro.protein_g, carb_g: macro.carb_g, fat_g: macro.fat_g },
    needs: { waterMl: needs.water.totalMl, proteinG: needs.protein.suggestedG, fiberG: needs.fiberG },
  };
}
