/**
 * Daily kcal / macro targets (nutrition.md §1, D-013 → NUT-17, D-015, NUT-01).
 *
 *   rate   = pace as % of body weight per week (NUT-17 FR-4): lose / recomp 0.25 · 0.5 · 0.75 ·
 *            1 (`hard`, BMI ≥ 23 only) · gain 0.1 · 0.25 · 0.5
 *   delta  = rate × weight × 7,700 kcal/kg ÷ 7 (BR-2), capped (BR-3): a deficit ≤ 25 % of TDEE
 *            (except `hard`) and ≤ 1,000 kcal; a surplus ≤ 20 % of TDEE
 *   kcal   = TDEE ∓ delta rounded to 10 kcal, never below the safety floor
 *            max(BMR, 1,200 F / 1,500 M) (BR-4)
 *   protein 1.6–2.2 g/kg (fat loss and recomp take the high end) · fat ≥ 0.6 g/kg · carb = remainder
 *   added sugar ≤ 10 % kcal · fiber / sodium optional (NUT-12)
 */
import {
  ACTIVITY_FACTORS,
  KCAL_PER_KG,
  bmr as computeBmr,
  safetyFloorKcal,
  tdee as computeTdee,
} from './energy';
import type {
  ActivityLevel,
  BodyProfile,
  ExperienceLevel,
  GoalType,
  NutritionTargets,
  Pace,
  ResolvedPace,
  Sex,
} from './types';

/**
 * Weight loss per pace, % of body weight per week (NUT-17 FR-4, replaces D-013's fixed kg).
 * Helms et al. (JISSN 2014) advise 0.5–1 %/week; Garthe et al. (IJSNEM 2011): 0.7 %/week kept
 * muscle and strength better than 1.4 %/week. `hard` ("Cấp tốc") is the 1 % ceiling.
 */
export const LOSS_PACE_PCT_PER_WEEK: Readonly<Record<ResolvedPace, number>> = {
  slow: 0.25,
  medium: 0.5,
  fast: 0.75,
  hard: 1,
};

/**
 * Weight gain per pace, % of body weight per week (no `hard`: it falls back to `fast`). Aragon's
 * guideline: ~1–1.5 % BW/month for beginners, 0.5–1 % intermediates, 0.25–0.5 % advanced.
 */
export const GAIN_PACE_PCT_PER_WEEK: Readonly<Record<Exclude<ResolvedPace, 'hard'>, number>> = {
  slow: 0.1,
  medium: 0.25,
  fast: 0.5,
};

/** Both tables by goal (`maintain` has no pace). */
export const PACE_PCT_PER_WEEK: Readonly<
  Record<Exclude<GoalType, 'maintain'>, Readonly<Partial<Record<ResolvedPace, number>>>>
> = {
  lose_fat: LOSS_PACE_PCT_PER_WEEK,
  recomp: LOSS_PACE_PCT_PER_WEEK,
  gain_muscle: GAIN_PACE_PCT_PER_WEEK,
};

/** BR-3: a planned deficit never exceeds 25 % of TDEE (except `hard`) nor 1,000 kcal/day. */
export const MAX_DEFICIT_TDEE_SHARE = 0.25;
export const MAX_DEFICIT_KCAL = 1000;
/** A planned surplus never exceeds 20 % of TDEE (engine v2; more is mostly fat). */
export const MAX_SURPLUS_TDEE_SHARE = 0.2;
/**
 * BR-5: "Cấp tốc" only opens at BMI ≥ 23 – the WHO "increased risk" cut-off for Asian
 * populations (Lancet 2004), the same value the auto pace uses.
 */
export const HARD_PACE_MIN_BMI = 23;

/** Goals that eat in a deficit (`lose_fat`, `recomp`). */
export function isLossGoal(goal: GoalType): goal is 'lose_fat' | 'recomp' {
  return goal === 'lose_fat' || goal === 'recomp';
}

/**
 * Protein g/kg per goal. Docs: 1.6–2.2 g/kg, fat loss takes the high end. Maintain uses
 * the low end and muscle gain 1.8 – protein needs are lower in a surplus than in a
 * deficit (Morton et al., Br J Sports Med 2018: benefit plateaus ≈1.6 g/kg; Helms et al.,
 * IJSNEM 2014: 2.3–3.1 g/kg FFM in a deficit). Recomp (NUT-18 BR-6) is a deficit: 2.2.
 */
export const PROTEIN_G_PER_KG: Readonly<Record<GoalType, number>> = {
  lose_fat: 2.2,
  recomp: 2.2,
  maintain: 1.6,
  gain_muscle: 1.8,
};
export const PROTEIN_MIN_G_PER_KG = 1.6;

/** Fat minimum (docs: ≥ 0.6 g/kg). */
export const FAT_MIN_G_PER_KG = 0.6;
/**
 * Default fat share of kcal when above the minimum. Docs are silent; 25 % sits inside the
 * IOM AMDR of 20–35 % (Dietary Reference Intakes for Energy and Macronutrients, 2005).
 */
export const FAT_DEFAULT_SHARE = 0.25;
/** Added sugar ≤ 10 % of kcal (docs; WHO Guideline: Sugars intake, 2015). */
export const SUGAR_MAX_SHARE = 0.1;
/** Fiber 14 g per 1,000 kcal (IOM DRI 2005 / Dietary Guidelines for Americans). */
export const FIBER_G_PER_1000_KCAL = 14;
/** Sodium < 2,000 mg/day (WHO Guideline: Sodium intake, 2012). */
export const SODIUM_MAX_MG = 2000;

/**
 * Body weight used for g/kg protein & fat. Docs are silent for overweight users; scaling
 * protein to total weight overshoots badly at high body fat (2.2 g/kg × 150 kg = 330 g).
 * We cap the reference at the weight corresponding to BMI 25 for the user's height,
 * a common clinical practice (ISSN position stand, Jäger et al. 2017, recommends scaling
 * to lean / goal weight in overweight individuals).
 */
export function referenceWeightKg(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return Math.min(weightKg, 25 * m * m);
}

export function bmiOf(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Why "Để app quyết định" picked a pace – codes for the app's explanation copy. */
export type AutoPaceReason =
  | 'body_fat_high'
  | 'body_fat_mid'
  | 'body_fat_low'
  | 'bmi_high'
  | 'bmi_mid'
  | 'bmi_low'
  | 'experience_beginner'
  | 'experience_intermediate'
  | 'experience_advanced'
  | 'experience_unknown'
  | 'low_adherence'
  | 'user_choice'
  /** `hard` was asked but is not open (BMI < 23 or not a fat-loss goal): `fast` instead. */
  | 'hard_locked'
  | 'maintain';

export interface PaceInput {
  goal: GoalType;
  pace: Pace;
  sex: Sex | null;
  weightKg: number;
  heightCm: number;
  bodyFatPct?: number | null;
  experience?: ExperienceLevel | null;
  /** Share (0–1) of recent logged days with kcal on target; < 0.6 slows the auto pace. */
  adherenceRate?: number | null;
}

export interface PaceResolution {
  /** `null` for `maintain`. */
  pace: ResolvedPace | null;
  reasons: AutoPaceReason[];
}

const SLOWER: Readonly<Record<ResolvedPace, ResolvedPace>> = { hard: 'fast', fast: 'medium', medium: 'slow', slow: 'slow' };

/** Body-fat cut-offs (ACE classification: "obese" ≥ 25 % men / ≥ 32 % women; "fitness" upper bound ~17 % / ~24 %). */
const BF_HIGH: Readonly<Record<Sex | 'unknown', number>> = { male: 25, female: 32, unknown: 28.5 };
const BF_LOW: Readonly<Record<Sex | 'unknown', number>> = { male: 15, female: 23, unknown: 19 };
/** WHO expert consultation for Asian populations (Lancet 2004): 23 = increased risk, 27.5 = high risk. */
const BMI_HIGH = 27.5;
const BMI_LOW = 23;
const LOW_ADHERENCE = 0.6;

/** BR-5: "Cấp tốc" is open for fat-loss goals (lose / recomp) at BMI ≥ 23. */
export function hardPaceAllowed(input: { goal: GoalType; weightKg: number; heightCm: number }): boolean {
  return isLossGoal(input.goal) && bmiOf(input.weightKg, input.heightCm) >= HARD_PACE_MIN_BMI;
}

/**
 * Resolves `auto` pace ("Để app quyết định", nutrition.md §1):
 * - fat loss: by body-fat % (falls back to Asian BMI cut-offs when unknown) → faster when
 *   there is more fat to lose (Helms et al. 2014 recommend 0.5–1 % BW/week, slower when
 *   lean); one step slower when recent adherence < 60 %.
 * - recomp (NUT-18 BR-6): new or returning lifters `medium`, trained > 1 year (`advanced`) `slow`.
 * - muscle gain: by training experience – beginner `medium`, intermediate / advanced `slow`
 *   (Aragon's guideline: ~1–1.5 % BW/month for beginners, 0.5–1 % intermediates,
 *   0.25–0.5 % advanced); unknown experience treated as beginner (onboarding asks it later).
 * Explicit user choices are returned unchanged, except `hard` where it is not open
 * ({@link hardPaceAllowed}): `fast` with reason `hard_locked`.
 */
export function resolvePace(input: PaceInput): PaceResolution {
  if (input.goal === 'maintain') return { pace: null, reasons: ['maintain'] };
  if (input.pace === 'hard' && !hardPaceAllowed(input)) return { pace: 'fast', reasons: ['hard_locked'] };
  if (input.pace !== 'auto') return { pace: input.pace, reasons: ['user_choice'] };

  if (input.goal === 'recomp') {
    switch (input.experience) {
      case 'advanced':
        return { pace: 'slow', reasons: ['experience_advanced'] };
      case 'intermediate':
        return { pace: 'medium', reasons: ['experience_intermediate'] };
      case 'beginner':
        return { pace: 'medium', reasons: ['experience_beginner'] };
      default:
        return { pace: 'medium', reasons: ['experience_unknown'] };
    }
  }

  if (input.goal === 'gain_muscle') {
    switch (input.experience) {
      case 'intermediate':
        return { pace: 'slow', reasons: ['experience_intermediate'] };
      case 'advanced':
        return { pace: 'slow', reasons: ['experience_advanced'] };
      case 'beginner':
        return { pace: 'medium', reasons: ['experience_beginner'] };
      default:
        return { pace: 'medium', reasons: ['experience_unknown'] };
    }
  }

  const reasons: AutoPaceReason[] = [];
  let pace: ResolvedPace;
  const bf = input.bodyFatPct;
  if (bf != null && Number.isFinite(bf) && bf > 0) {
    const key = input.sex ?? 'unknown';
    if (bf >= BF_HIGH[key]) {
      pace = 'fast';
      reasons.push('body_fat_high');
    } else if (bf < BF_LOW[key]) {
      pace = 'slow';
      reasons.push('body_fat_low');
    } else {
      pace = 'medium';
      reasons.push('body_fat_mid');
    }
  } else {
    const bmi = bmiOf(input.weightKg, input.heightCm);
    if (bmi >= BMI_HIGH) {
      pace = 'fast';
      reasons.push('bmi_high');
    } else if (bmi < BMI_LOW) {
      pace = 'slow';
      reasons.push('bmi_low');
    } else {
      pace = 'medium';
      reasons.push('bmi_mid');
    }
  }
  if (input.adherenceRate != null && input.adherenceRate < LOW_ADHERENCE && pace !== 'slow') {
    pace = SLOWER[pace];
    reasons.push('low_adherence');
  }
  return { pace, reasons };
}

/** Planned % of body weight per week (unsigned, 0 for maintain); `hard` when gaining = `fast`. */
export function pacePctPerWeek(goal: GoalType, pace: ResolvedPace | null): number {
  if (goal === 'maintain' || pace === null) return 0;
  if (goal === 'gain_muscle') return GAIN_PACE_PCT_PER_WEEK[pace === 'hard' ? 'fast' : pace];
  return LOSS_PACE_PCT_PER_WEEK[pace];
}

/** Signed planned weight change (kg/week) = % × body weight: negative for fat loss / recomp, 0 for maintain. */
export function plannedKgPerWeek(goal: GoalType, pace: ResolvedPace | null, weightKg: number): number {
  const kg = (pacePctPerWeek(goal, pace) / 100) * weightKg;
  if (kg === 0) return 0;
  return isLossGoal(goal) ? -kg : kg;
}

/** kcal/day for a signed kg/week change: `kg × 7,700 / 7` (−0.5 → −550). */
export function dailyDeltaKcal(kgPerWeek: number): number {
  return Math.round((kgPerWeek * KCAL_PER_KG) / 7);
}

/** Which limit trimmed the planned delta (BR-3). */
export type DeltaCap = 'tdee_share' | 'max_kcal' | 'surplus_share';

export interface PaceEnergy {
  /** Planned % of body weight per week (unsigned). */
  pctPerWeek: number;
  /** Signed kg/week before caps and the floor. */
  plannedKgPerWeek: number;
  /** Signed kcal/day before caps, rounded. */
  plannedDailyDeltaKcal: number;
  /** Signed kcal/day after the caps, rounded. */
  cappedDailyDeltaKcal: number;
  cap: DeltaCap | null;
  /** TDEE + capped delta, rounded to 1 kcal (before 10-kcal rounding and the floor). */
  rawKcal: number;
  kcal: number;
  floorApplied: boolean;
  /** kcal − TDEE. */
  effectiveDailyDeltaKcal: number;
  /** (kcal − TDEE) × 7 ÷ 7,700, 3 decimals. */
  effectiveKgPerWeek: number;
}

/**
 * The pace → kcal step shared by `computeTargets` and the TDEE calculator (BR-2 → BR-4):
 * delta = % × weight × 7,700 ÷ 7 (unrounded); a deficit is capped at 25 % of TDEE (not for `hard`)
 * and at 1,000 kcal, a surplus at 20 % of TDEE; kcal = max(round10(TDEE + delta), floor).
 */
export function paceEnergy(input: {
  goal: GoalType;
  pace: ResolvedPace | null;
  weightKg: number;
  tdeeKcal: number;
  floorKcal: number;
}): PaceEnergy {
  const { goal, pace, tdeeKcal, floorKcal } = input;
  const pctPerWeek = pacePctPerWeek(goal, pace);
  const kgPerWeek = plannedKgPerWeek(goal, pace, input.weightKg);
  const planned = (kgPerWeek * KCAL_PER_KG) / 7;
  let size = Math.abs(planned);
  let cap: DeltaCap | null = null;
  if (isLossGoal(goal)) {
    const shareCap = MAX_DEFICIT_TDEE_SHARE * tdeeKcal;
    if (pace !== 'hard' && size > shareCap) {
      size = shareCap;
      cap = 'tdee_share';
    }
    if (size > MAX_DEFICIT_KCAL) {
      size = MAX_DEFICIT_KCAL;
      cap = 'max_kcal';
    }
  } else if (goal === 'gain_muscle') {
    const surplusCap = MAX_SURPLUS_TDEE_SHARE * tdeeKcal;
    if (size > surplusCap) {
      size = surplusCap;
      cap = 'surplus_share';
    }
  }
  const delta = planned < 0 ? -size : size;
  const rounded = round10(tdeeKcal + delta);
  const kcal = Math.max(rounded, floorKcal);
  const effective = kcal - tdeeKcal;
  return {
    pctPerWeek,
    plannedKgPerWeek: Math.round(kgPerWeek * 1000) / 1000,
    plannedDailyDeltaKcal: Math.round(planned),
    cappedDailyDeltaKcal: Math.round(delta),
    cap,
    rawKcal: Math.round(tdeeKcal + delta),
    kcal,
    floorApplied: rounded < floorKcal,
    effectiveDailyDeltaKcal: effective,
    effectiveKgPerWeek: Math.round(((effective * 7) / KCAL_PER_KG) * 1000) / 1000,
  };
}

export interface TargetsInput extends BodyProfile {
  activityLevel: ActivityLevel;
  goal: GoalType;
  pace: Pace;
  bodyFatPct?: number | null;
  experience?: ExperienceLevel | null;
  adherenceRate?: number | null;
  /**
   * TDEE to use instead of BMR × factor – e.g. the value from the weekly adaptive
   * adjustment (HLT-03). When absent the initial TDEE is computed.
   */
  tdeeKcal?: number | null;
}

/** Numbers behind the targets – stored in `nutrition_targets.explanation` (jsonb). */
export interface TargetsExplanation {
  bmrKcal: number;
  activityFactor: number;
  tdeeKcal: number;
  tdeeSource: 'formula' | 'provided';
  goal: GoalType;
  requestedPace: Pace;
  resolvedPace: ResolvedPace | null;
  paceReasons: AutoPaceReason[];
  /** Planned % of body weight per week (NUT-17), 0 for maintain. */
  pctPerWeek: number;
  /** Signed kg/week from the pace (% × weight), 3 decimals, before caps and the floor. */
  plannedKgPerWeek: number;
  plannedDailyDeltaKcal: number;
  /** Limit that trimmed the delta (BR-3), null when none did. */
  deltaCap: DeltaCap | null;
  rawKcal: number;
  floorKcal: number;
  floorApplied: boolean;
  effectiveDailyDeltaKcal: number;
  effectiveKgPerWeek: number;
  referenceWeightKg: number;
  proteinGPerKg: number;
  fatMinG: number;
  /** Macros had to be trimmed (fat → minimum, then protein → 1.6 g/kg) to fit kcal. */
  macrosTrimmed: boolean;
}

export interface TargetsResult {
  targets: NutritionTargets;
  explanation: TargetsExplanation;
}

const round10 = (x: number): number => Math.round(x / 10) * 10;
const round1 = (x: number): number => Math.round(x * 10) / 10;

/**
 * Splits a kcal target into protein / fat / carb grams.
 * protein = refWeight × g/kg; fat = max(0.6 g/kg, 25 % kcal); carb = remaining kcal / 4.
 * If the remainder is negative (very low kcal, heavy user) fat is trimmed to its minimum,
 * then protein to 1.6 g/kg; carb never goes below 0.
 */
export function splitMacros(input: {
  kcal: number;
  referenceWeightKg: number;
  proteinGPerKg: number;
}): { protein_g: number; fat_g: number; carb_g: number; fatMinG: number; trimmed: boolean } {
  const { kcal, referenceWeightKg: w } = input;
  let protein = Math.round(w * input.proteinGPerKg);
  const fatMin = Math.round(w * FAT_MIN_G_PER_KG);
  let fat = Math.max(fatMin, Math.round((kcal * FAT_DEFAULT_SHARE) / 9));
  let rest = kcal - protein * 4 - fat * 9;
  let trimmed = false;
  if (rest < 0) {
    trimmed = true;
    fat = Math.max(fatMin, fat - Math.ceil(-rest / 9));
    rest = kcal - protein * 4 - fat * 9;
  }
  if (rest < 0) {
    const proteinMin = Math.round(w * PROTEIN_MIN_G_PER_KG);
    protein = Math.max(proteinMin, protein - Math.ceil(-rest / 4));
    rest = kcal - protein * 4 - fat * 9;
  }
  return { protein_g: protein, fat_g: fat, carb_g: Math.max(0, Math.round(rest / 4)), fatMinG: fatMin, trimmed };
}

/** Added-sugar limit in grams: 10 % of kcal / 4 kcal/g, rounded down. */
export function sugarLimitG(kcal: number): number {
  return Math.floor((kcal * SUGAR_MAX_SHARE) / 4);
}

/** Fiber target in grams: 14 g / 1,000 kcal. */
export function fiberTargetG(kcal: number): number {
  return Math.round((kcal / 1000) * FIBER_G_PER_1000_KCAL);
}

/**
 * Computes the full daily target set (NUT-01). Pure: the caller stores the result as a new
 * `nutrition_targets` row with `reason` `initial` / `weekly_adjust` / `goal_change`.
 */
export function computeTargets(input: TargetsInput): TargetsResult {
  const bmrKcal = computeBmr(input);
  const tdeeSource = input.tdeeKcal != null ? 'provided' : 'formula';
  const tdeeKcal =
    input.tdeeKcal != null ? Math.round(input.tdeeKcal) : computeTdee(bmrKcal, input.activityLevel);
  if (!Number.isFinite(tdeeKcal) || tdeeKcal <= 0) throw new RangeError('tdee_must_be_positive');

  const resolution = resolvePace(input);
  const floorKcal = safetyFloorKcal(bmrKcal, input.sex);
  const energy = paceEnergy({ goal: input.goal, pace: resolution.pace, weightKg: input.weightKg, tdeeKcal, floorKcal });
  const { kcal } = energy;

  const refW = referenceWeightKg(input.weightKg, input.heightCm);
  const proteinGPerKg = PROTEIN_G_PER_KG[input.goal];
  const macros = splitMacros({ kcal, referenceWeightKg: refW, proteinGPerKg });

  return {
    targets: {
      tdee_kcal: tdeeKcal,
      kcal,
      protein_g: macros.protein_g,
      carb_g: macros.carb_g,
      fat_g: macros.fat_g,
      sugar_g: sugarLimitG(kcal),
      fiber_g: fiberTargetG(kcal),
      sodium_mg: SODIUM_MAX_MG,
    },
    explanation: {
      bmrKcal: Math.round(bmrKcal),
      activityFactor: ACTIVITY_FACTORS[input.activityLevel],
      tdeeKcal,
      tdeeSource,
      goal: input.goal,
      requestedPace: input.pace,
      resolvedPace: resolution.pace,
      paceReasons: resolution.reasons,
      pctPerWeek: energy.pctPerWeek,
      plannedKgPerWeek: energy.plannedKgPerWeek,
      plannedDailyDeltaKcal: energy.plannedDailyDeltaKcal,
      deltaCap: energy.cap,
      rawKcal: energy.rawKcal,
      floorKcal,
      floorApplied: energy.floorApplied,
      effectiveDailyDeltaKcal: energy.effectiveDailyDeltaKcal,
      effectiveKgPerWeek: energy.effectiveKgPerWeek,
      referenceWeightKg: round1(refW),
      proteinGPerKg,
      fatMinG: macros.fatMinG,
      macrosTrimmed: macros.trimmed,
    },
  };
}
