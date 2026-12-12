/**
 * Detailed plan ("Kế hoạch chi tiết", NUT-17 · NUT-18 · PRG-07): every number the pace / deadline
 * questions and the plan page show, from the survey answers. Port of the validated canvas engine
 * (plan2/engine.js) on top of `computeTargets`, so the targets the page explains are the ones saved.
 *
 *   targets   computeTargets: % pace, deficit caps (25 % TDEE except `hard`, 1,000 kcal), floor
 *   ETA       |target − weight| ÷ effective kg/week (from the final kcal, so floor and caps count);
 *             range ×0.9 … ×1.25 (BR-8). `hard` needing > 12 weeks: 12 weeks, a 2-week diet break
 *             at maintenance, then `medium` until the target (BR-5)
 *   deadline  required rate = |target − weight| ÷ weeks left; status ≤ 0.5 / ≤ 0.75 / ≤ 1 / > 1 %
 *             of body weight per week (gain ≤ 0.25 / ≤ 0.5 / more) (BR-7); on time / days late
 *   muscle    recomp at ≤ 0.5 %/week (+ rounding tolerance) expects fat loss + muscle gain (slower
 *             when trained > 1 year), faster = "keep muscle (hard to gain)" (BR-6)
 * Pure, no I/O. Codes only – the app translates.
 */
import { addDays, daysInMonth, diffDays, makeLocalDate, type LocalDate } from '../time';
import { KCAL_PER_KG } from './energy';
import {
  bmiOf,
  computeTargets,
  hardPaceAllowed,
  isLossGoal,
  MAX_DEFICIT_KCAL,
  MAX_DEFICIT_TDEE_SHARE,
  MAX_SURPLUS_TDEE_SHARE,
  type AutoPaceReason,
  type TargetsInput,
  type TargetsResult,
} from './targets';
import type { GoalType, Pace, ResolvedPace } from './types';

/** Deadline presets of the target question, in months ("1, 2, 3, 6 tháng", FR-3). */
export const DEADLINE_PRESET_MONTHS = [1, 2, 3, 6] as const;
/** Paces compared on the pace question and the plan page (FR-4, FR-7). */
export const PLAN_PACES: readonly ResolvedPace[] = ['slow', 'medium', 'fast', 'hard'];
/** BR-8: the goal date is shown as a range, ×0.9 to ×1.25 of the computed time. */
export const ETA_RANGE = { early: 0.9, late: 1.25 } as const;
/** BR-5: "Cấp tốc" at most 12 weeks in a row, then 2 weeks at maintenance (MATADOR, Byrne 2018). */
export const HARD_PACE_MAX_WEEKS = 12;
export const DIET_BREAK_WEEKS = 2;
/** After the target: 2 weeks to raise intake back to maintenance. */
export const REVERSE_DIET_WEEKS = 2;
/** BR-6: recomp above 0.5 %/week means "keep muscle"; 0.55 leaves room for kcal rounding. */
export const RECOMP_MAX_PCT_PER_WEEK = 0.55;
/** BR-7 zones, % of body weight per week. */
export const DEADLINE_ZONES_PCT = { loss: { easy: 0.5, ok: 0.75, hard: 1 }, gain: { easy: 0.25, ok: 0.5 } } as const;
/** Weight-training sessions per week the plan asks for (FR-6: `hard` and recomp need 3). */
export const TRAINING_SESSIONS = { base: 2, demanding: 3 } as const;
/** Lowest target BMI the plan accepts as healthy (WHO). */
export const MIN_TARGET_BMI = 18.5;
/** Meals the protein is split over ("Chia 4 bữa"). */
export const PROTEIN_MEALS = 4;
/** Rate that counts as "on the way" (same as eta.ts). */
const MIN_KG_PER_WEEK = 0.01;

export type DeadlineStatus = 'easy' | 'ok' | 'hard' | 'over';

/** What the plan means for muscle (BR-6), for the "Kỳ vọng về cơ" card. */
export type MuscleOutlook = 'keep' | 'keep_hard' | 'recomp' | 'recomp_slow' | 'gain' | 'maintain';

export type PlanPhaseKind = 'deficit' | 'surplus' | 'maintain' | 'diet_break' | 'continue' | 'reverse';

export interface PlanPhase {
  kind: PlanPhaseKind;
  /** 1-based week the phase starts. */
  fromWeek: number;
  /** Last week (inclusive), `null` = open-ended. */
  toWeek: number | null;
  /** Pace of the phase (`null` for maintenance phases). */
  pace: ResolvedPace | null;
  kcal: number;
  /** kcal − TDEE. */
  deltaKcal: number;
  /** Signed kg/week. */
  kgPerWeek: number;
  /** Unsigned % of body weight per week. */
  pctPerWeek: number;
}

export type SafetyCheckId =
  | 'rate'
  | 'deficit_kcal'
  | 'deficit_share'
  | 'floor'
  | 'target_bmi'
  | 'hard_weeks'
  | 'surplus_share'
  | 'gain_rate'
  | 'maintain';

/** One "Giới hạn an toàn" row: `value` against `limit` (units by id: %, kcal, BMI, weeks). */
export interface SafetyCheck {
  id: SafetyCheckId;
  ok: boolean;
  value: number;
  limit: number;
}

export interface RequiredRate {
  /** Unsigned kg/week to reach the target by the deadline. */
  kgPerWeek: number;
  /** Unsigned % of body weight per week. */
  pctPerWeek: number;
  status: DeadlineStatus;
}

export interface PlanDeadline extends RequiredRate {
  date: LocalDate;
  /** Days from the start date to the deadline. */
  days: number;
  /** The plan reaches the target by the deadline. */
  meets: boolean;
  /** Plan days − deadline days (negative = days to spare), `null` without an ETA. */
  lateDays: number | null;
}

export interface PlanInput extends TargetsInput {
  /** The user's today – the plan starts here. */
  startDate: LocalDate;
  /** `goals.target_weight_kg`; `null` = no target (no ETA, no deadline). */
  targetWeightKg: number | null;
  /** `goals.target_date`; ignored without a target or before / on the start date. */
  targetDate?: LocalDate | null;
}

export interface PlanSummary {
  /** What gets saved (`nutrition_targets`), exactly as `computeTargets` returns it. */
  result: TargetsResult;
  goal: GoalType;
  requestedPace: Pace;
  /** Resolved pace, `null` for maintain. */
  pace: ResolvedPace | null;
  paceReasons: AutoPaceReason[];
  losing: boolean;
  gaining: boolean;
  /** BR-5: "Cấp tốc" open for this body and goal. */
  hardAllowed: boolean;
  bmi: number;
  targetBmi: number | null;
  /** Nominal pace, % of body weight per week. */
  pctPerWeek: number;
  kcal: number;
  tdeeKcal: number;
  /** |kcal − TDEE|. */
  deltaKcal: number;
  /** |kcal − TDEE| as a rounded % of TDEE. */
  deltaSharePct: number;
  /** Unsigned kg/week the final kcal gives (7,700 kcal/kg). */
  effectiveKgPerWeek: number;
  /** Unsigned % of body weight per week the final kcal gives. */
  effectivePctPerWeek: number;
  /** |target − weight|, `null` without a target or for maintain. */
  diffKg: number | null;
  /** Weeks to the target (phases included), `null` when it cannot be reached at this kcal. */
  weeks: number | null;
  days: number | null;
  eta: LocalDate | null;
  etaRange: { early: LocalDate; late: LocalDate; earlyDays: number; lateDays: number } | null;
  deadline: PlanDeadline | null;
  muscle: MuscleOutlook;
  trainingSessionsPerWeek: number;
  proteinPerMealG: number;
  phases: PlanPhase[];
  safety: SafetyCheck[];
}

const round2 = (x: number): number => Math.round(x * 100) / 100;

/** `today` + `months` calendar months, clamped to the month's last day (31/1 + 1 → 28/2). */
export function deadlineFromMonths(today: LocalDate, months: number): LocalDate {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const d = Number(today.slice(8, 10));
  const index = y * 12 + (m - 1) + Math.trunc(months);
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return makeLocalDate(year, month, Math.min(d, daysInMonth(year, month)));
}

/** BR-7 zone for a required rate (% of body weight per week). */
export function deadlineStatus(goal: GoalType, pctPerWeek: number): DeadlineStatus {
  if (goal === 'gain_muscle') {
    const z = DEADLINE_ZONES_PCT.gain;
    return pctPerWeek <= z.easy ? 'easy' : pctPerWeek <= z.ok ? 'ok' : 'over';
  }
  const z = DEADLINE_ZONES_PCT.loss;
  return pctPerWeek <= z.easy ? 'easy' : pctPerWeek <= z.ok ? 'ok' : pctPerWeek <= z.hard ? 'hard' : 'over';
}

/**
 * Rate needed to reach the target in `days` (BR-7): |current − target| ÷ (days ÷ 7). `null` for
 * maintain, without a positive number of days, or when the target is not in the goal's direction.
 */
export function requiredRate(input: {
  goal: GoalType;
  weightKg: number;
  targetWeightKg: number | null;
  days: number;
}): RequiredRate | null {
  const { goal, weightKg, targetWeightKg, days } = input;
  if (goal === 'maintain' || targetWeightKg == null || !(days > 0) || !(weightKg > 0)) return null;
  const diff = targetWeightKg - weightKg;
  if ((isLossGoal(goal) && diff >= 0) || (goal === 'gain_muscle' && diff <= 0)) return null;
  const kgPerWeek = Math.abs(diff) / (days / 7);
  const pctPerWeek = (kgPerWeek / weightKg) * 100;
  return { kgPerWeek, pctPerWeek, status: deadlineStatus(goal, pctPerWeek) };
}

/** Phase-1 numbers of a targets result. */
function phaseOf(kind: PlanPhaseKind, r: TargetsResult, weightKg: number, fromWeek: number, toWeek: number | null): PlanPhase {
  const e = r.explanation;
  const kgPerWeek = (e.effectiveDailyDeltaKcal * 7) / KCAL_PER_KG;
  return {
    kind,
    fromWeek,
    toWeek,
    pace: e.resolvedPace,
    kcal: r.targets.kcal,
    deltaKcal: e.effectiveDailyDeltaKcal,
    kgPerWeek,
    pctPerWeek: (Math.abs(kgPerWeek) / weightKg) * 100,
  };
}

function maintenancePhase(kind: 'diet_break' | 'reverse' | 'maintain', tdeeKcal: number, fromWeek: number, toWeek: number | null): PlanPhase {
  return { kind, fromWeek, toWeek, pace: null, kcal: tdeeKcal, deltaKcal: 0, kgPerWeek: 0, pctPerWeek: 0 };
}

/**
 * The whole plan (FR-7): targets, ETA and its range, deadline status, muscle outlook, training
 * need, phases and safety checks. Throws like `computeTargets` on an invalid body profile.
 */
export function planSummary(input: PlanInput): PlanSummary {
  const result = computeTargets(input);
  const { targets, explanation: e } = result;
  const { goal, weightKg, heightCm } = input;
  const losing = isLossGoal(goal);
  const gaining = goal === 'gain_muscle';
  const tdeeKcal = e.tdeeKcal;
  const kcal = targets.kcal;
  const deltaKcal = Math.abs(kcal - tdeeKcal);
  const kgPerWeek = (deltaKcal * 7) / KCAL_PER_KG;
  const pctNow = (kgPerWeek / weightKg) * 100;
  const pace = e.resolvedPace;
  const bmi = bmiOf(weightKg, heightCm);

  // Target in the goal's direction (validated by the app; anything else gives no ETA).
  const target = goal === 'maintain' ? null : input.targetWeightKg;
  const signed = target == null ? null : target - weightKg;
  const towards =
    signed != null && ((losing && signed < 0) || (gaining && signed > 0) || Math.abs(signed) < MIN_KG_PER_WEEK);
  const diffKg = signed == null ? null : Math.abs(signed);

  // Weeks to the target, with BR-5's break for a long `hard` plan.
  const phases: PlanPhase[] = [];
  let weeks: number | null = null;
  if (goal === 'maintain') {
    phases.push(maintenancePhase('maintain', kcal, 1, null));
  } else if (diffKg == null || !towards || kgPerWeek < MIN_KG_PER_WEEK) {
    phases.push(phaseOf(losing ? 'deficit' : 'surplus', result, weightKg, 1, null));
  } else {
    const plain = diffKg / kgPerWeek;
    if (pace === 'hard' && plain > HARD_PACE_MAX_WEEKS) {
      const medium = computeTargets({ ...input, pace: 'medium' });
      const mediumKg = (Math.abs(medium.explanation.effectiveDailyDeltaKcal) * 7) / KCAL_PER_KG;
      const left = diffKg - HARD_PACE_MAX_WEEKS * kgPerWeek;
      const breakEnd = HARD_PACE_MAX_WEEKS + DIET_BREAK_WEEKS;
      weeks = mediumKg >= MIN_KG_PER_WEEK ? breakEnd + left / mediumKg : null;
      phases.push(phaseOf('deficit', result, weightKg, 1, HARD_PACE_MAX_WEEKS));
      phases.push(maintenancePhase('diet_break', tdeeKcal, HARD_PACE_MAX_WEEKS + 1, breakEnd));
      phases.push(phaseOf('continue', medium, weightKg, breakEnd + 1, weeks == null ? null : Math.ceil(weeks)));
    } else {
      weeks = plain;
      const wk = Math.max(1, Math.ceil(plain));
      phases.push(phaseOf(losing ? 'deficit' : 'surplus', result, weightKg, 1, wk));
      phases.push(maintenancePhase('reverse', tdeeKcal, wk + 1, wk + REVERSE_DIET_WEEKS));
    }
  }

  const days = weeks == null ? null : Math.round(weeks * 7);
  const eta = days == null ? null : addDays(input.startDate, days);
  const etaRange =
    days == null
      ? null
      : (() => {
          const earlyDays = Math.round(days * ETA_RANGE.early);
          const lateDays = Math.round(days * ETA_RANGE.late);
          return { early: addDays(input.startDate, earlyDays), late: addDays(input.startDate, lateDays), earlyDays, lateDays };
        })();

  // Deadline (BR-7).
  let deadline: PlanDeadline | null = null;
  if (input.targetDate && target != null) {
    const dlDays = diffDays(input.startDate, input.targetDate);
    const req = requiredRate({ goal, weightKg, targetWeightKg: target, days: dlDays });
    if (req) {
      deadline = {
        ...req,
        date: input.targetDate,
        days: dlDays,
        meets: days != null && days <= dlDays,
        lateDays: days == null ? null : days - dlDays,
      };
    }
  }

  // Muscle outlook (BR-6).
  let muscle: MuscleOutlook = 'keep';
  if (goal === 'recomp') {
    muscle = pctNow <= RECOMP_MAX_PCT_PER_WEEK ? (input.experience === 'advanced' ? 'recomp_slow' : 'recomp') : 'keep_hard';
  } else if (gaining) muscle = 'gain';
  else if (goal === 'maintain') muscle = 'maintain';

  const targetBmi = target == null ? null : bmiOf(target, heightCm);
  const deltaSharePct = Math.round((deltaKcal / tdeeKcal) * 100);
  const safety: SafetyCheck[] = [];
  if (losing) {
    safety.push({ id: 'rate', ok: pctNow <= 1.0001, value: round2(pctNow), limit: 1 });
    safety.push({ id: 'deficit_kcal', ok: deltaKcal <= MAX_DEFICIT_KCAL, value: deltaKcal, limit: MAX_DEFICIT_KCAL });
    safety.push({ id: 'deficit_share', ok: deltaSharePct <= MAX_DEFICIT_TDEE_SHARE * 100, value: deltaSharePct, limit: MAX_DEFICIT_TDEE_SHARE * 100 });
    safety.push({ id: 'floor', ok: !e.floorApplied, value: kcal, limit: e.floorKcal });
    if (targetBmi != null) safety.push({ id: 'target_bmi', ok: targetBmi >= MIN_TARGET_BMI, value: Math.round(targetBmi * 10) / 10, limit: MIN_TARGET_BMI });
    if (pace === 'hard' && diffKg != null && kgPerWeek >= MIN_KG_PER_WEEK) {
      const hardWeeks = diffKg / kgPerWeek;
      safety.push({ id: 'hard_weeks', ok: hardWeeks <= HARD_PACE_MAX_WEEKS, value: Math.ceil(hardWeeks), limit: HARD_PACE_MAX_WEEKS });
    }
  } else if (gaining) {
    safety.push({ id: 'surplus_share', ok: deltaSharePct <= MAX_SURPLUS_TDEE_SHARE * 100, value: deltaSharePct, limit: MAX_SURPLUS_TDEE_SHARE * 100 });
    safety.push({ id: 'gain_rate', ok: pctNow <= 0.5 + 1e-4, value: round2(pctNow), limit: 0.5 });
  } else {
    safety.push({ id: 'maintain', ok: true, value: kcal, limit: tdeeKcal });
  }

  return {
    result,
    goal,
    requestedPace: input.pace,
    pace,
    paceReasons: e.paceReasons,
    losing,
    gaining,
    hardAllowed: hardPaceAllowed(input),
    bmi,
    targetBmi,
    pctPerWeek: e.pctPerWeek,
    kcal,
    tdeeKcal,
    deltaKcal,
    deltaSharePct,
    effectiveKgPerWeek: kgPerWeek,
    effectivePctPerWeek: pctNow,
    diffKg: goal === 'maintain' ? null : diffKg,
    weeks,
    days,
    eta,
    etaRange,
    deadline,
    muscle,
    trainingSessionsPerWeek: goal === 'recomp' || pace === 'hard' ? TRAINING_SESSIONS.demanding : TRAINING_SESSIONS.base,
    proteinPerMealG: Math.round(targets.protein_g / PROTEIN_MEALS),
    phases,
    safety,
  };
}

/** One summary per pace in {@link PLAN_PACES} (the pace question and the page's comparison). */
export function comparePaces(input: Omit<PlanInput, 'pace'>): Record<ResolvedPace, PlanSummary> {
  return Object.fromEntries(PLAN_PACES.map((p) => [p, planSummary({ ...input, pace: p })])) as Record<
    ResolvedPace,
    PlanSummary
  >;
}

export interface PlanPathPoint {
  day: number;
  kg: number;
}

/**
 * Expected weight by day for the chart (FR-7): phases in order, flat at the target once reached.
 * Span = max(ETA, deadline, 28 days) × 1.08 (room for the labels), `samples` + 1 points.
 */
export function planWeightPath(
  plan: PlanSummary,
  input: { weightKg: number; targetWeightKg: number | null },
  samples = 24,
): { spanDays: number; points: PlanPathPoint[] } {
  const spanDays = Math.max(plan.days ?? 0, plan.deadline?.days ?? 0, 28) * 1.08;
  const target = plan.goal === 'maintain' ? null : input.targetWeightKg;
  const weightAt = (day: number): number => {
    let kg = input.weightKg;
    let left = day / 7;
    for (const ph of plan.phases) {
      const length = ph.toWeek == null ? Infinity : ph.toWeek - ph.fromWeek + 1;
      const w = Math.min(left, length);
      kg += ph.kgPerWeek * w;
      left -= w;
      if (left <= 0) break;
    }
    if (target != null && plan.days != null && day >= plan.days) return target;
    if (target != null) kg = plan.losing ? Math.max(kg, target) : Math.min(kg, target);
    return kg;
  };
  const points: PlanPathPoint[] = [];
  for (let k = 0; k <= samples; k++) {
    const day = (spanDays * k) / samples;
    points.push({ day, kg: weightAt(day) });
  }
  return { spanDays, points };
}
