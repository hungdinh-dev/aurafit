/**
 * Daily movement target: the activity kcal the plan's TDEE already counts on, split into the
 * day's weights session, steps and a walk (treadmill incline or level) that makes up the rest.
 *
 * - Target T = round10((activity factor − 1.1) × BMR). The factor also holds the ~10 % thermic
 *   effect of food, so this is the same "built-in active energy" the usual-day fallback uses
 *   ({@link ACTIVITY_FACTOR_BASE}). It is not extra burn on top of the TDEE: it is the movement
 *   the TDEE assumes. Missing it shrinks the real deficit; going past it feeds the activity bonus.
 * - Plan for the day: weights session (training days, light gym MET like the logged sessions),
 *   the step goal (ACSM horizontal walking cost, stride from height), and a walk of
 *   ⌈(T − gym − steps) ÷ walk kcal/min⌉ minutes rounded up to 5.
 * - Done: the day's activity kcal A(d) (device all-day energy or the logged sessions), plus the
 *   steps' kcal when no device all-day number already holds them.
 * Pure functions, no I/O.
 */
import { sessionEnergy, speedMet, type GymLevel } from '../health/cardio';
import { ACTIVITY_FACTOR_BASE } from './activityBonus';

/** Default step goal of the plan. */
export const MOVE_STEP_GOAL = 8000;
/** Default walk: 5 km/h at 10 % incline (a common treadmill setting). */
export const MOVE_WALK_DEFAULT = { speedKmh: 5, inclinePct: 10 } as const;
/** Weights session length when no program says otherwise (same as the program generator). */
export const MOVE_GYM_DEFAULT_MIN = 60;
/** Walk minutes are planned in steps of 5. */
export const MOVE_WALK_STEP_MIN = 5;
/** Above this many planned walk minutes the target is probably above the user's real activity. */
export const MOVE_WALK_LONG_MIN = 60;
/** Stride ≈ 0.415 × height (walking, men and women averaged); 0.7 m without a height. */
export const STRIDE_HEIGHT_SHARE = 0.415;
export const DEFAULT_STRIDE_M = 0.7;
/** ACSM horizontal walking cost: 0.1 ml O₂ per kg per metre; ~5 kcal per litre O₂. */
const WALK_ML_PER_KG_M = 0.1;
const KCAL_PER_L_O2 = 5;
const MIN_PER_DAY = 1440;

const isPositive = (x: number | null | undefined): x is number => x != null && Number.isFinite(x) && x > 0;
const round10 = (x: number): number => Math.round(x / 10) * 10;
const ceilTo = (x: number, step: number): number => Math.ceil(x / step) * step;

/** Activity kcal the TDEE holds: round10((factor − 1.1) × BMR), never below 0. */
export function moveBudgetKcal(bmrKcal: number, activityFactor: number): number {
  if (!isPositive(bmrKcal) || !isPositive(activityFactor)) return 0;
  return Math.max(0, round10((activityFactor - ACTIVITY_FACTOR_BASE) * bmrKcal));
}

/** Stride length (m) from the height: 0.415 × height, else {@link DEFAULT_STRIDE_M}. */
export function strideM(heightCm: number | null | undefined): number {
  return isPositive(heightCm) ? (STRIDE_HEIGHT_SHARE * heightCm) / 100 : DEFAULT_STRIDE_M;
}

/**
 * Net kcal of walking `steps` steps on the level: distance × 0.1 ml/kg/m × kg × 5 kcal/L
 * (ACSM horizontal cost, the part above rest, so it does not depend on the pace). Rounded.
 */
export function stepsNetKcal(input: { steps: number; weightKg: number; heightCm?: number | null }): number {
  if (!isPositive(input.steps) || !isPositive(input.weightKg)) return 0;
  const metres = input.steps * strideM(input.heightCm);
  return Math.round((metres * WALK_ML_PER_KG_M * input.weightKg * KCAL_PER_L_O2) / 1000);
}

/**
 * Net kcal per minute of a walk at `speedKmh` and `inclinePct` (ACSM walking equation with grade,
 * {@link speedMet}): MET × kg ÷ 60 − BMR ÷ 1440. `null` when the speed is outside 3–7.5 km/h.
 */
export function walkNetKcalPerMin(input: {
  speedKmh: number;
  inclinePct: number;
  weightKg: number;
  bmrKcal: number;
}): number | null {
  if (!isPositive(input.weightKg) || !isPositive(input.bmrKcal)) return null;
  const met = speedMet('walk', input.speedKmh, input.inclinePct);
  if (met === null) return null;
  return Math.max(0, (met * input.weightKg) / 60 - input.bmrKcal / MIN_PER_DAY);
}

export interface MoveTargetInput {
  bmrKcal: number;
  activityFactor: number;
  weightKg: number;
  heightCm?: number | null;
  /** A weights session is planned that day (program or survey training days). */
  trainingDay: boolean;
  /** Planned session length; default {@link MOVE_GYM_DEFAULT_MIN}. */
  gymMinutes?: number | null;
  gymLevel?: GymLevel;
  /** Default {@link MOVE_STEP_GOAL}. */
  stepGoal?: number;
  /** Default {@link MOVE_WALK_DEFAULT}. */
  walk?: { speedKmh: number; inclinePct: number };
  /** What the day has so far. */
  done: {
    /** A(d): device all-day active energy or the logged sessions' net kcal. */
    activeKcal: number;
    /** Steps counted that day, `null` when unknown. */
    steps: number | null;
    /** A device all-day number is in `activeKcal`, so the steps are already inside it. */
    stepsInActive: boolean;
  };
}

export interface MoveTarget {
  /** Activity kcal the plan's TDEE counts on (T). */
  targetKcal: number;
  plan: {
    gym: { minutes: number; kcal: number } | null;
    steps: { steps: number; kcal: number };
    /** Walk that makes up T − gym − steps (0 minutes when the rest already covers it). */
    walk: {
      speedKmh: number;
      inclinePct: number;
      minutes: number;
      kcal: number;
      kcalPerMin: number;
      /** The same kcal walked at 0 % incline and the same speed. */
      levelMinutes: number;
    };
  };
  /** kcal done so far: A(d) + steps when not in A(d). */
  doneKcal: number;
  /** Steps' kcal counted in `doneKcal` (0 when they are inside A(d) or unknown). */
  stepsDoneKcal: number;
  /** max(0, T − done). */
  leftKcal: number;
  /** 0–1. */
  progress: number;
  /** Walk minutes at the chosen speed / incline that cover `leftKcal`, rounded up to 5. */
  walkMinutesLeft: number;
  /** Same at 0 % incline. */
  levelMinutesLeft: number;
  /** Planned walk is longer than {@link MOVE_WALK_LONG_MIN}: the activity level may be set too high. */
  long: boolean;
}

/**
 * The day's movement target (see the file comment). `null` without a BMR, weight or activity
 * factor, or when the walk speed has no equation (outside 3–7.5 km/h).
 */
export function dailyMoveTarget(input: MoveTargetInput): MoveTarget | null {
  const { bmrKcal, activityFactor, weightKg } = input;
  if (!isPositive(bmrKcal) || !isPositive(weightKg) || !isPositive(activityFactor)) return null;
  const walkSetting = input.walk ?? MOVE_WALK_DEFAULT;
  const perMin = walkNetKcalPerMin({ ...walkSetting, weightKg, bmrKcal });
  const levelPerMin = walkNetKcalPerMin({ speedKmh: walkSetting.speedKmh, inclinePct: 0, weightKg, bmrKcal });
  if (!isPositive(perMin) || !isPositive(levelPerMin)) return null;

  const targetKcal = moveBudgetKcal(bmrKcal, activityFactor);

  const gymMinutes = isPositive(input.gymMinutes) ? Math.round(input.gymMinutes) : MOVE_GYM_DEFAULT_MIN;
  const gym = input.trainingDay
    ? {
        minutes: gymMinutes,
        kcal: sessionEnergy({ activity: 'gym', gymLevel: input.gymLevel ?? 'light', durationMin: gymMinutes, weightKg, bmrKcal })
          .netKcal,
      }
    : null;

  const stepGoal = isPositive(input.stepGoal) ? Math.round(input.stepGoal) : MOVE_STEP_GOAL;
  const steps = { steps: stepGoal, kcal: stepsNetKcal({ steps: stepGoal, weightKg, heightCm: input.heightCm }) };

  const walkNeed = Math.max(0, targetKcal - (gym?.kcal ?? 0) - steps.kcal);
  const walkMinutes = walkNeed > 0 ? ceilTo(walkNeed / perMin, MOVE_WALK_STEP_MIN) : 0;

  const stepsDoneKcal =
    input.done.stepsInActive || input.done.steps == null
      ? 0
      : stepsNetKcal({ steps: input.done.steps, weightKg, heightCm: input.heightCm });
  const active = Number.isFinite(input.done.activeKcal) ? Math.max(0, Math.round(input.done.activeKcal)) : 0;
  const doneKcal = active + stepsDoneKcal;
  const leftKcal = Math.max(0, targetKcal - doneKcal);

  return {
    targetKcal,
    plan: {
      gym,
      steps,
      walk: {
        speedKmh: walkSetting.speedKmh,
        inclinePct: walkSetting.inclinePct,
        minutes: walkMinutes,
        kcal: Math.round(walkMinutes * perMin),
        kcalPerMin: Math.round(perMin * 10) / 10,
        levelMinutes: walkNeed > 0 ? ceilTo(walkNeed / levelPerMin, MOVE_WALK_STEP_MIN) : 0,
      },
    },
    doneKcal,
    stepsDoneKcal,
    leftKcal,
    progress: targetKcal > 0 ? Math.min(1, doneKcal / targetKcal) : 1,
    walkMinutesLeft: leftKcal > 0 ? ceilTo(leftKcal / perMin, MOVE_WALK_STEP_MIN) : 0,
    levelMinutesLeft: leftKcal > 0 ? ceilTo(leftKcal / levelPerMin, MOVE_WALK_STEP_MIN) : 0,
    long: walkMinutes > MOVE_WALK_LONG_MIN,
  };
}

