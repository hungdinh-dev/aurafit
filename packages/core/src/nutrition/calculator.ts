/**
 * TDEE / BMR calculator (CAL-02, screen 43 "Máy tính TDEE / BMR + lộ trình mục tiêu").
 * Spec: docs/01-discovery/research/01-dinh-duong-va-may-tinh.md §3.0–3.3, mockup CalcTdee.dc.html.
 *
 * Builds on energy.ts and targets.ts (Mifflin–St Jeor, activity factors, safety floor, pace table,
 * 7,700 kcal/kg, macro split). This file only adds:
 * - Katch–McArdle BMR and the automatic formula choice (Mifflin–St Jeor stays the default);
 * - the ± band shown next to every estimate;
 * - one target set per goal / pace. It is assembled exactly like `computeTargets`, but with the BMR
 *   of the chosen formula (so the safety floor uses the same BMR the user sees). A test keeps the
 *   Mifflin path identical to `computeTargets`, so "Dùng làm mục tiêu" stores what onboarding would;
 * - who may pick a weight-loss pace and whether a pace is fast for the user's body weight;
 * - the week-by-week weight path drawn by the roadmap chart.
 */
import {
  ACTIVITY_FACTORS,
  KCAL_PER_KG,
  bmr as mifflinBmr,
  safetyFloorKcal,
  tdee as tdeeFromBmr,
} from './energy';
import { GOAL_TOLERANCE_KG, MIN_RATE_KG_PER_WEEK } from './eta';
import {
  PROTEIN_G_PER_KG,
  SODIUM_MAX_MG,
  bmiOf,
  dailyDeltaKcal,
  fiberTargetG,
  plannedKgPerWeek,
  referenceWeightKg,
  splitMacros,
  sugarLimitG,
  type TargetsResult,
} from './targets';
import type { ActivityLevel, BodyProfile, GoalType, ResolvedPace, Sex } from './types';

const round10 = (x: number): number => Math.round(x / 10) * 10;
const round1 = (x: number): number => Math.round(x * 10) / 10;

// ---------------------------------------------------------------------------------------------
// BMR formula

export type BmrFormula = 'mifflin_st_jeor' | 'katch_mcardle';

/** Why a formula was picked – codes for the app's explanation copy. */
export type BmrFormulaReason =
  | 'no_body_fat'
  | 'body_fat_out_of_range'
  | 'body_fat_obese'
  | 'body_fat_known';

/** Body-fat values the lean-mass formulas accept (spec §3.2: trusted when 3–60 %). */
export const BODY_FAT_PCT_RANGE = { min: 3, max: 60 } as const;

/**
 * At or above these body-fat values the spec keeps Mifflin–St Jeor ("Béo phì → Mifflin", §3.2;
 * Frankenfield et al. 2005 found it the most reliable equation in obese adults). Cut-offs: ACE
 * classification "obese" ≥ 25 % men / ≥ 32 % women – the same values `resolvePace` uses.
 * Unknown sex takes the lower one (the safer choice: Mifflin sooner).
 */
export const OBESE_BODY_FAT_PCT: Readonly<Record<Sex, number>> = { male: 25, female: 32 };

/** Lean body mass in kg: `weight × (1 − BF% / 100)`. */
export function leanBodyMassKg(weightKg: number, bodyFatPct: number): number {
  return weightKg * (1 - bodyFatPct / 100);
}

/**
 * Katch–McArdle: `370 + 21.6 × LBM` (kg), the same for men and women (McArdle, Katch & Katch,
 * "Exercise Physiology"; spec §3.2 test case A3: LBM 63.75 → 1,747). Not rounded.
 */
export function bmrKatchMcArdle(leanMassKg: number): number {
  if (!Number.isFinite(leanMassKg) || leanMassKg <= 0) throw new RangeError('lean_mass_must_be_positive');
  return 370 + 21.6 * leanMassKg;
}

/**
 * Automatic formula choice (FEATURES CAL-02 "tự chọn công thức"; spec §3.2 `chooseBmrFormula`):
 * Katch–McArdle when the user knows a plausible body-fat % below the obese range, otherwise
 * Mifflin–St Jeor. (Cunningham / ten Haaf for athletes are not offered yet.)
 */
export function chooseBmrFormula(input: { sex: Sex | null; bodyFatPct?: number | null }): {
  formula: BmrFormula;
  reason: BmrFormulaReason;
} {
  const bf = input.bodyFatPct;
  if (bf == null) return { formula: 'mifflin_st_jeor', reason: 'no_body_fat' };
  if (!Number.isFinite(bf) || bf < BODY_FAT_PCT_RANGE.min || bf > BODY_FAT_PCT_RANGE.max) {
    return { formula: 'mifflin_st_jeor', reason: 'body_fat_out_of_range' };
  }
  const obese = input.sex ? OBESE_BODY_FAT_PCT[input.sex] : OBESE_BODY_FAT_PCT.male;
  if (bf >= obese) return { formula: 'mifflin_st_jeor', reason: 'body_fat_obese' };
  return { formula: 'katch_mcardle', reason: 'body_fat_known' };
}

export interface BmrEstimate {
  /** kcal/day, not rounded. */
  kcal: number;
  formula: BmrFormula;
  reason: BmrFormulaReason;
  /** Lean body mass used by Katch–McArdle, `null` for Mifflin–St Jeor. */
  leanMassKg: number | null;
}

export interface CalculatorBody extends BodyProfile {
  /** Optional body-fat %; switches to Katch–McArdle when plausible (see `chooseBmrFormula`). */
  bodyFatPct?: number | null;
}

/** BMR with the automatically chosen formula. */
export function estimateBmr(p: CalculatorBody): BmrEstimate {
  const choice = chooseBmrFormula(p);
  if (choice.formula === 'katch_mcardle') {
    const lbm = leanBodyMassKg(p.weightKg, p.bodyFatPct as number);
    return { kcal: bmrKatchMcArdle(lbm), ...choice, leanMassKg: lbm };
  }
  return { kcal: mifflinBmr(p), ...choice, leanMassKg: null };
}

// ---------------------------------------------------------------------------------------------
// Uncertainty band

/**
 * ± share shown with every estimate: Mifflin–St Jeor predicts resting energy within ±10 % of the
 * measured value for only ~70–80 % of adults (Frankenfield et al., J Am Diet Assoc 2005;105:775-89;
 * spec §3.0 "số tròn + dải").
 */
export const ESTIMATE_UNCERTAINTY = 0.1;

/** `kcal ± share`, each end rounded to 10 kcal (spec example: 2,633 → 2,370–2,900). */
export function estimateBand(kcal: number, share: number = ESTIMATE_UNCERTAINTY): { low: number; high: number } {
  return { low: Math.round((kcal * (1 - share)) / 10) * 10, high: Math.round((kcal * (1 + share)) / 10) * 10 };
}

// ---------------------------------------------------------------------------------------------
// Who may diet, and how fast

/** Adults only for a deficit (spec §3.0: "Đối tượng: 18–80 tuổi"). */
export const MIN_AGE_FOR_LOSS = 18;
/** WHO underweight cut-off – below it no weight-loss pace is offered (spec §3.0). */
export const MIN_BMI_FOR_LOSS = 18.5;

export type LossBlocker = 'under_18' | 'underweight' | 'at_floor';

/**
 * Reasons a weight-loss pace must not be offered (spec §3.0: under 18, pregnant / breastfeeding,
 * BMI < 18.5 → only "giữ cân" and advice to see a professional). Pregnancy is not asked; the app
 * shows it in the disclaimer instead. `at_floor`: the TDEE is already at or below the safety floor,
 * so any "deficit" would be clamped to (or above) maintenance – move more instead of eating less.
 */
export function weightLossBlockers(p: {
  ageYears: number;
  weightKg: number;
  heightCm: number;
  energy?: Pick<CalculatorEnergy, 'tdeeKcal' | 'floorKcal'>;
}): LossBlocker[] {
  const out: LossBlocker[] = [];
  if (p.ageYears < MIN_AGE_FOR_LOSS) out.push('under_18');
  if (bmiOf(p.weightKg, p.heightCm) < MIN_BMI_FOR_LOSS) out.push('underweight');
  if (p.energy && round10(p.energy.tdeeKcal) <= p.energy.floorKcal) out.push('at_floor');
  return out;
}

/**
 * Weekly loss above 1 % of body weight costs lean mass (Helms et al., IJSNEM 2014: 0.5–1 % BW/week).
 */
export const MAX_ADVISED_LOSS_SHARE_PER_WEEK = 0.01;
/**
 * Weekly gain above ~0.5 % of body weight (≈ 2 %/month) is above even the beginner range of
 * 1–1.5 % BW/month (Aragon's guideline, cited by `resolvePace`) – the extra is mostly fat.
 */
export const MAX_ADVISED_GAIN_SHARE_PER_WEEK = 0.005;

/** |kg per week| as a share of body weight (0.005 = 0.5 %/week). */
export function weeklyChangeShare(kgPerWeek: number, weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  return Math.abs(kgPerWeek) / weightKg;
}

/** True when the rate is faster than the advised share of body weight for its direction. */
export function isFasterThanAdvised(kgPerWeek: number, weightKg: number): boolean {
  const share = weeklyChangeShare(kgPerWeek, weightKg);
  if (kgPerWeek < 0) return share > MAX_ADVISED_LOSS_SHARE_PER_WEEK + 1e-9;
  if (kgPerWeek > 0) return share > MAX_ADVISED_GAIN_SHARE_PER_WEEK + 1e-9;
  return false;
}

// ---------------------------------------------------------------------------------------------
// Energy + targets

export interface CalculatorInput extends CalculatorBody {
  activityLevel: ActivityLevel;
}

export interface CalculatorEnergy {
  bmr: BmrEstimate;
  activityFactor: number;
  /** BMR × activity factor, whole kcal. */
  tdeeKcal: number;
  /** ± band around the TDEE. */
  band: { low: number; high: number };
  /** max(BMR of the chosen formula, 1,200 F / 1,500 M), rounded up to 10. */
  floorKcal: number;
}

/** BMR (chosen formula), TDEE, its band and the safety floor. */
export function calculateEnergy(input: CalculatorInput): CalculatorEnergy {
  const estimate = estimateBmr(input);
  const tdeeKcal = tdeeFromBmr(estimate.kcal, input.activityLevel);
  return {
    bmr: estimate,
    activityFactor: ACTIVITY_FACTORS[input.activityLevel],
    tdeeKcal,
    band: estimateBand(tdeeKcal),
    floorKcal: safetyFloorKcal(estimate.kcal, input.sex),
  };
}

export interface CalculatorTargetsInput extends CalculatorInput {
  goal: GoalType;
  /** Explicit pace; ignored (and may be `null`) for `maintain`. */
  pace: ResolvedPace | null;
}

export interface CalculatorTargets extends TargetsResult {
  energy: CalculatorEnergy;
  /** |effective kg/week| ÷ body weight. */
  weeklyShare: number;
  /** Effective rate is faster than advised for the user's body weight. */
  fasterThanAdvised: boolean;
}

/**
 * Targets for one goal / pace, assembled like `computeTargets` (same pace table, kcal rounding,
 * floor, macro split, sugar / fiber / sodium) but with the calculator's BMR. The `explanation`
 * has the same shape as `computeTargets`'s, so it can be stored in `nutrition_targets.explanation`.
 */
export function calculatorTargets(input: CalculatorTargetsInput): CalculatorTargets {
  const energy = calculateEnergy(input);
  const pace = input.goal === 'maintain' ? null : input.pace;
  const kgPerWeek = plannedKgPerWeek(input.goal, pace);
  const delta = dailyDeltaKcal(kgPerWeek);
  const rawKcal = energy.tdeeKcal + delta;
  const rounded = round10(rawKcal);
  const kcal = Math.max(rounded, energy.floorKcal);
  const effectiveDelta = kcal - energy.tdeeKcal;
  const effectiveKgPerWeek = Math.round(((effectiveDelta * 7) / KCAL_PER_KG) * 1000) / 1000;

  const refW = referenceWeightKg(input.weightKg, input.heightCm);
  const proteinGPerKg = PROTEIN_G_PER_KG[input.goal];
  const macros = splitMacros({ kcal, referenceWeightKg: refW, proteinGPerKg });

  return {
    targets: {
      tdee_kcal: energy.tdeeKcal,
      kcal,
      protein_g: macros.protein_g,
      carb_g: macros.carb_g,
      fat_g: macros.fat_g,
      sugar_g: sugarLimitG(kcal),
      fiber_g: fiberTargetG(kcal),
      sodium_mg: SODIUM_MAX_MG,
    },
    explanation: {
      bmrKcal: Math.round(energy.bmr.kcal),
      activityFactor: energy.activityFactor,
      tdeeKcal: energy.tdeeKcal,
      tdeeSource: 'formula',
      goal: input.goal,
      requestedPace: pace ?? 'auto',
      resolvedPace: pace,
      paceReasons: pace === null ? ['maintain'] : ['user_choice'],
      plannedKgPerWeek: kgPerWeek,
      plannedDailyDeltaKcal: delta,
      rawKcal,
      floorKcal: energy.floorKcal,
      floorApplied: rounded < energy.floorKcal,
      effectiveDailyDeltaKcal: effectiveDelta,
      effectiveKgPerWeek,
      referenceWeightKg: round1(refW),
      proteinGPerKg,
      fatMinG: macros.fatMinG,
      macrosTrimmed: macros.trimmed,
    },
    energy,
    weeklyShare: weeklyChangeShare(effectiveKgPerWeek, input.weightKg),
    fasterThanAdvised: isFasterThanAdvised(effectiveKgPerWeek, input.weightKg),
  };
}

// ---------------------------------------------------------------------------------------------
// Roadmap

/** Shortest horizon of the roadmap chart (mockup: "Dự báo 12 tuần"). */
export const ROADMAP_MIN_WEEKS = 12;
/** Longest horizon (2 years); further goals are shown as "not reached within the chart". */
export const ROADMAP_MAX_WEEKS = 104;

export interface WeightPathPoint {
  week: number;
  weightKg: number;
}

export interface WeightPath {
  /** One point per week, `week` 0 = today. */
  points: WeightPathPoint[];
  /** Week the target is reached (0 = already there), `null` when not heading towards it. */
  reachWeek: number | null;
  /** Last week of the chart (multiple of 4, ≥ 12, ≤ 104). */
  weeks: number;
}

/**
 * Week-by-week projection for the roadmap: a straight line at the plan's effective rate that
 * holds at the target once reached (mockup: "Chạm 68 kg ở tuần 9, sau đó chuyển sang giữ cân").
 * Horizon: long enough to show the target being reached (+ a few weeks), rounded up to 4 weeks,
 * between `ROADMAP_MIN_WEEKS` and `ROADMAP_MAX_WEEKS`.
 */
export function projectWeightPath(input: {
  startKg: number;
  targetKg: number | null;
  kgPerWeek: number;
}): WeightPath {
  const { startKg, targetKg, kgPerWeek } = input;
  const distance = targetKg == null ? null : targetKg - startKg;
  const moving = Math.abs(kgPerWeek) >= MIN_RATE_KG_PER_WEEK;
  let reachWeek: number | null = null;
  if (distance !== null && Math.abs(distance) <= GOAL_TOLERANCE_KG) reachWeek = 0;
  else if (distance !== null && moving && Math.sign(distance) === Math.sign(kgPerWeek)) {
    reachWeek = Math.ceil(Math.abs(distance) / Math.abs(kgPerWeek) - 1e-9);
  }
  const wanted = reachWeek === null ? ROADMAP_MIN_WEEKS : Math.ceil((reachWeek + 1) / 4) * 4;
  const weeks = Math.min(ROADMAP_MAX_WEEKS, Math.max(ROADMAP_MIN_WEEKS, wanted));

  const holdAtTarget = moving && reachWeek !== null && targetKg !== null;
  const points: WeightPathPoint[] = [];
  for (let week = 0; week <= weeks; week++) {
    let kg = startKg + (moving ? kgPerWeek * week : 0);
    if (holdAtTarget) kg = kgPerWeek < 0 ? Math.max(kg, targetKg) : Math.min(kg, targetKg);
    points.push({ week, weightKg: Math.round(kg * 100) / 100 });
  }
  return { points, reachWeek, weeks };
}
