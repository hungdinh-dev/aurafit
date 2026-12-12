/**
 * Input handling of the TDEE / BMR calculator (screen 43, CAL-02): profile prefill, example values,
 * limits, target-weight defaults and what "Dùng làm mục tiêu" would change in the profile.
 * Every formula lives in `@aurafit/core` (`nutrition.calculatorTargets`, `calculateEnergy`…).
 */
import { nutrition, time } from '@aurafit/core';

export type TdeeInputs = {
  sex: nutrition.Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: nutrition.ActivityLevel;
  /** "Tôi biết % mỡ cơ thể" switch. */
  knowsBodyFat: boolean;
  bodyFatPct: number;
  goal: ToolGoal;
  pace: ToolPace;
  targetWeightKg: number;
};

/**
 * The calculator offers the three classic goals and paces only: "Giảm mỡ, tăng cơ" (recomp) and
 * "Cấp tốc" (hard) need the full survey (experience, deadline, safety checks – NUT-17).
 */
export type ToolGoal = Exclude<nutrition.GoalType, 'recomp'>;
export type ToolPace = Exclude<nutrition.ResolvedPace, 'hard'>;

export const ACTIVITY_LEVELS: readonly nutrition.ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

/** Factor ≥ 1.725 is only chosen after a confirmation (spec 01-dinh-duong-va-may-tinh §3.3). */
export function needsActivityConfirmation(level: nutrition.ActivityLevel): boolean {
  return nutrition.ACTIVITY_FACTORS[level] >= 1.725;
}

export const GOALS: readonly ToolGoal[] = ['lose_fat', 'maintain', 'gain_muscle'];
export const PACES: readonly ToolPace[] = ['slow', 'medium', 'fast'];

/** Stepper / input limits: body ranges of `nutrition.validateBodyProfile`, body fat of the calculator. */
export const LIMITS = {
  age: { min: 13, max: 100, step: 1 },
  height: { min: 100, max: 250, step: 1 },
  weight: { min: 25, max: 350, step: 0.5 },
  bodyFat: { min: nutrition.BODY_FAT_PCT_RANGE.min, max: nutrition.BODY_FAT_PCT_RANGE.max, step: 1 },
  /** `goals.target_weight_kg` accepts 20–400; the body range is stricter. */
  target: { min: 25, max: 350, step: 0.5 },
} as const;

/** Sample values (CalcTdee mockup) when signed out or when the profile lacks a field. */
export const EXAMPLE_INPUTS: TdeeInputs = {
  sex: 'male',
  ageYears: 28,
  heightCm: 172,
  weightKg: 74,
  activity: 'moderate',
  knowsBodyFat: false,
  bodyFatPct: 18,
  goal: 'lose_fat',
  pace: 'medium',
  // = `targetWeightFor('lose_fat', 74, 172)` (5 kg below).
  targetWeightKg: 69,
};

/** Profile values the calculator reads (and may write back on "Dùng làm mục tiêu"). */
export type ProfileField = 'sex' | 'age' | 'height' | 'weight' | 'activity' | 'bodyFat';
/** Fields without which the prefill falls back to example values. */
export const REQUIRED_FIELDS: readonly ProfileField[] = ['sex', 'age', 'height', 'weight', 'activity'];

export type ProfileSnapshot = {
  sex: string | null;
  birth_date: string | null;
  height_cm: number | null;
  activity_level: string | null;
  body_fat_pct: number | null;
  experience_level: string | null;
};

export type GoalSnapshot = { goal_type: string; pace: string; target_weight_kg: number | null };

export type TdeePrefill = {
  values: Partial<TdeeInputs>;
  /** Required fields the profile does not have. */
  missing: ProfileField[];
  /** Latest weigh-in, compared on apply (a different weight is logged as a new weigh-in). */
  latestWeight: { date: string; weightKg: number } | null;
  /** Age the stored birth date gives today. */
  profileAge: number | null;
};

const isSex = (v: unknown): v is nutrition.Sex => v === 'male' || v === 'female';
const isActivity = (v: unknown): v is nutrition.ActivityLevel =>
  typeof v === 'string' && (ACTIVITY_LEVELS as readonly string[]).includes(v);
const isGoal = (v: unknown): v is ToolGoal => typeof v === 'string' && (GOALS as readonly string[]).includes(v);
const isPace = (v: unknown): v is ToolPace =>
  typeof v === 'string' && (PACES as readonly string[]).includes(v);

/** Parses "74,5" or "74.5"; `null` when not a number. */
export function parseDecimal(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Values from the profile, the latest weigh-in and the current goal (no network – pure). */
export function prefillFromProfile(input: {
  profile: ProfileSnapshot | null;
  latestWeight: { date: string; weightKg: number } | null;
  goal: GoalSnapshot | null;
  today: string;
}): TdeePrefill {
  const { profile, latestWeight, goal, today } = input;
  const values: Partial<TdeeInputs> = {};
  let profileAge: number | null = null;

  if (isSex(profile?.sex)) values.sex = profile.sex;
  if (profile?.birth_date && time.isValidLocalDate(profile.birth_date)) {
    profileAge = time.ageOn(profile.birth_date, today);
    if (profileAge >= LIMITS.age.min && profileAge <= LIMITS.age.max) values.ageYears = profileAge;
  }
  const height = profile?.height_cm == null ? NaN : Number(profile.height_cm);
  if (Number.isFinite(height) && height >= LIMITS.height.min && height <= LIMITS.height.max) {
    values.heightCm = Math.round(height);
  }
  if (isActivity(profile?.activity_level)) values.activity = profile.activity_level;
  const bf = profile?.body_fat_pct == null ? NaN : Number(profile.body_fat_pct);
  if (Number.isFinite(bf) && bf >= LIMITS.bodyFat.min && bf <= LIMITS.bodyFat.max) {
    values.knowsBodyFat = true;
    values.bodyFatPct = Math.round(bf);
  }
  if (latestWeight && Number.isFinite(latestWeight.weightKg)) {
    values.weightKg = clamp(roundTo(latestWeight.weightKg, 0.1), LIMITS.weight.min, LIMITS.weight.max);
  }

  if (goal && isGoal(goal.goal_type)) {
    values.goal = goal.goal_type;
    if (isPace(goal.pace)) values.pace = goal.pace;
    else if (goal.goal_type !== 'maintain' && values.weightKg != null && values.heightCm != null) {
      // "Để app quyết định": show the pace the app picked for them.
      const resolved = nutrition.resolvePace({
        goal: goal.goal_type,
        pace: 'auto',
        sex: values.sex ?? null,
        weightKg: values.weightKg,
        heightCm: values.heightCm,
        bodyFatPct: values.knowsBodyFat ? values.bodyFatPct : null,
        experience:
          profile?.experience_level === 'beginner' ||
          profile?.experience_level === 'intermediate' ||
          profile?.experience_level === 'advanced'
            ? profile.experience_level
            : null,
      });
      if (isPace(resolved.pace)) values.pace = resolved.pace;
    }
    const target = goal.target_weight_kg == null ? NaN : Number(goal.target_weight_kg);
    if (Number.isFinite(target)) values.targetWeightKg = clamp(roundTo(target, 0.5), LIMITS.target.min, LIMITS.target.max);
  }

  const has: Record<ProfileField, boolean> = {
    sex: values.sex != null,
    age: values.ageYears != null,
    height: values.heightCm != null,
    weight: values.weightKg != null,
    activity: values.activity != null,
    bodyFat: values.knowsBodyFat === true,
  };
  return { values, missing: REQUIRED_FIELDS.filter((f) => !has[f]), latestWeight, profileAge };
}

/**
 * Target weight shown for a goal: `candidate` when it points the right way, otherwise a default –
 * 5 kg below (never below the BMI 18.5 weight) for fat loss, 3 kg above for muscle gain.
 */
export function targetWeightFor(
  goal: ToolGoal,
  weightKg: number,
  heightCm: number,
  candidate?: number | null,
): number {
  if (goal === 'maintain') return roundTo(weightKg, 0.5);
  if (candidate != null && Number.isFinite(candidate)) {
    if (goal === 'lose_fat' && candidate < weightKg - 0.25) return candidate;
    if (goal === 'gain_muscle' && candidate > weightKg + 0.25) return candidate;
  }
  if (goal === 'gain_muscle') return clamp(roundTo(weightKg + 3, 0.5), LIMITS.target.min, LIMITS.target.max);
  const m = heightCm / 100;
  const healthyMin = Math.ceil(nutrition.MIN_BMI_FOR_LOSS * m * m * 2) / 2;
  const target = Math.max(roundTo(weightKg - 5, 0.5), healthyMin);
  return clamp(Math.min(target, roundTo(weightKg - 0.5, 0.5)), LIMITS.target.min, LIMITS.target.max);
}

/**
 * Example ← profile ← the user's edits. The target weight follows the chosen goal: an edited or
 * stored target is kept while it points the goal's way, otherwise a default is used.
 */
export function resolveInputs(edits: Partial<TdeeInputs>, prefill: Partial<TdeeInputs>): TdeeInputs {
  const merged: TdeeInputs = { ...EXAMPLE_INPUTS, ...prefill, ...edits };
  const targetWeightKg = targetWeightFor(
    merged.goal,
    merged.weightKg,
    merged.heightCm,
    edits.targetWeightKg ?? prefill.targetWeightKg,
  );
  return { ...merged, targetWeightKg };
}

/** Target-weight stepper range for a goal (always on the goal's side of the current weight). */
export function targetLimits(goal: ToolGoal, weightKg: number): { min: number; max: number } {
  const below = Math.floor((weightKg - 0.5) * 2) / 2;
  const above = Math.ceil((weightKg + 0.5) * 2) / 2;
  if (goal === 'lose_fat') return { min: LIMITS.target.min, max: Math.max(LIMITS.target.min, below) };
  if (goal === 'gain_muscle') return { min: Math.min(LIMITS.target.max, above), max: LIMITS.target.max };
  return { min: LIMITS.target.min, max: LIMITS.target.max };
}

/** Body profile for the core functions (body fat only when the switch is on). */
export function toCalculatorInput(inputs: TdeeInputs): nutrition.CalculatorInput {
  return {
    sex: inputs.sex,
    ageYears: inputs.ageYears,
    heightCm: inputs.heightCm,
    weightKg: inputs.weightKg,
    activityLevel: inputs.activity,
    bodyFatPct: inputs.knowsBodyFat ? inputs.bodyFatPct : null,
  };
}

/** Profile fields "Dùng làm mục tiêu" would write because they differ from what is stored. */
export function profileChanges(inputs: TdeeInputs, prefill: TdeePrefill): ProfileField[] {
  const v = prefill.values;
  const out: ProfileField[] = [];
  if (v.sex !== inputs.sex) out.push('sex');
  if (prefill.profileAge !== inputs.ageYears) out.push('age');
  if (v.heightCm !== inputs.heightCm) out.push('height');
  if (!prefill.latestWeight || Math.abs(prefill.latestWeight.weightKg - inputs.weightKg) >= 0.05) out.push('weight');
  if (v.activity !== inputs.activity) out.push('activity');
  if (inputs.knowsBodyFat && (!v.knowsBodyFat || v.bodyFatPct !== inputs.bodyFatPct)) out.push('bodyFat');
  return out;
}

/**
 * `profiles.birth_date` for an age typed in the calculator: 1 July like onboarding
 * (`birthDateFromYear`), one year earlier when that would make the person a year too young today.
 */
export function birthDateForAge(age: number, today: string): string {
  const year = Number(today.slice(0, 4));
  const midYear = time.makeLocalDate(year - age, 7, 1);
  return time.ageOn(midYear, today) === age ? midYear : time.makeLocalDate(year - age - 1, 7, 1);
}

export type PaceOption = {
  pace: ToolPace;
  result: nutrition.CalculatorTargets;
  /** Weeks to the target weight at this pace's effective rate (`null` = not reached). */
  reachWeek: number | null;
};

export type TdeeResult = {
  energy: nutrition.CalculatorEnergy;
  /** Why weight loss is not offered (only for the `lose_fat` goal). */
  blockers: nutrition.LossBlocker[];
  /** Goal the numbers are for: a blocked `lose_fat` falls back to `maintain`. */
  goal: ToolGoal;
  /** Pace the numbers are for (`null` for maintain). */
  pace: ToolPace | null;
  /** One option per pace (slow / medium / fast); empty for maintain. */
  options: PaceOption[];
  selected: nutrition.CalculatorTargets;
  /** Weekly forecast for the selected option. */
  path: nutrition.WeightPath;
  /** Target weight the forecast aims at (`null` for maintain). */
  targetKg: number | null;
};

/** Everything the result step shows, from the inputs alone (pure). */
export function computeTdeeResult(inputs: TdeeInputs): TdeeResult {
  const body = toCalculatorInput(inputs);
  const energy = nutrition.calculateEnergy(body);
  const blockers =
    inputs.goal === 'lose_fat'
      ? nutrition.weightLossBlockers({
          ageYears: inputs.ageYears,
          weightKg: inputs.weightKg,
          heightCm: inputs.heightCm,
          energy,
        })
      : [];
  const goal: ToolGoal = blockers.length > 0 ? 'maintain' : inputs.goal;
  const targetKg = goal === 'maintain' ? null : inputs.targetWeightKg;

  const options: PaceOption[] =
    goal === 'maintain'
      ? []
      : PACES.map((pace) => {
          const result = nutrition.calculatorTargets({ ...body, goal, pace });
          const { reachWeek } = nutrition.projectWeightPath({
            startKg: inputs.weightKg,
            targetKg,
            kgPerWeek: result.explanation.effectiveKgPerWeek,
          });
          return { pace, result, reachWeek };
        });
  const chosen = options.find((o) => o.pace === inputs.pace) ?? options[1];
  const selected = chosen?.result ?? nutrition.calculatorTargets({ ...body, goal: 'maintain', pace: null });
  const path = nutrition.projectWeightPath({
    startKg: inputs.weightKg,
    targetKg,
    kgPerWeek: selected.explanation.effectiveKgPerWeek,
  });
  return { energy, blockers, goal, pace: chosen?.pace ?? null, options, selected, path, targetKg };
}
