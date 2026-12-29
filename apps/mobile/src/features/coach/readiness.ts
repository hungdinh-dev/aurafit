/**
 * "How is training readiness calculated?" (screen 66, WRK-06): data → `workout.computeReadiness`
 * input, and its result → display rows (every factor, counted or not, with the values behind it).
 * The score itself always comes from core; this file never re-scores.
 */
import { workout } from '@aurafit/core';

/** All factors in the order of `READINESS_WEIGHTS` (sleep first). */
export const READINESS_FACTORS = Object.keys(workout.READINESS_WEIGHTS) as workout.ReadinessFactorCode[];

/**
 * Where each factor scores 0 and 100 in `computeReadiness` (linear in between), for the
 * explanation copy. `readiness.test.ts` checks these against core so the copy cannot drift.
 * Units: % of target (sleep, kcal, protein), rating 1–5, % of the usual 3-day hard sets,
 * bpm above the usual resting HR, % recovered.
 */
export const READINESS_RAMPS: Readonly<Record<workout.ReadinessFactorCode, { zero: number; full: number }>> = {
  sleep_duration: { zero: 60, full: 100 },
  sleep_quality: { zero: 1, full: 5 },
  kcal_yesterday: { zero: 50, full: 90 },
  protein_yesterday: { zero: 40, full: 90 },
  training_load: { zero: 200, full: 100 },
  resting_hr: { zero: 10, full: 0 },
  muscle_recovery: { zero: 30, full: 80 },
};

/** What the app knows today, before it becomes a core `ReadinessInput`. */
export interface ReadinessSources {
  sleepMin: number | null;
  sleepTargetMin: number | null;
  /** 1–5 manual rating of last night. */
  sleepQuality: number | null;
  kcalYesterday: number | null;
  kcalTargetYesterday: number | null;
  proteinYesterdayG: number | null;
  proteinTargetG: number | null;
  /** `trainingLoad(sets, now)` – hard sets in the last 3 days and the usual amount (null without history). */
  load: { last3: number; baseline: number | null };
  restingHr: number | null;
  restingHrBaseline: number | null;
  /** `plannedRecoveryPct(exercises, muscles)` of today's session. */
  plannedMusclesRecoveryPct: number | null;
}

export function buildReadinessInput(s: ReadinessSources): workout.ReadinessInput {
  // A closed day keeps 0 kcal when no food was logged: that is "not known", not "ate nothing".
  const ateYesterday = (s.kcalYesterday ?? 0) > 0;
  return {
    sleepMin: s.sleepMin,
    sleepTargetMin: s.sleepTargetMin,
    sleepQuality: s.sleepQuality,
    kcalYesterday: ateYesterday ? s.kcalYesterday : null,
    kcalTargetYesterday: s.kcalTargetYesterday,
    proteinYesterdayG: ateYesterday ? s.proteinYesterdayG : null,
    proteinTargetG: s.proteinTargetG,
    // Without a usual amount there is nothing to compare the last 3 days with.
    hardSetsLast3Days: s.load.baseline === null ? null : s.load.last3,
    baselineHardSets3Days: s.load.baseline,
    restingHr: s.restingHr,
    restingHrBaseline: s.restingHrBaseline,
    plannedMusclesRecoveryPct: s.plannedMusclesRecoveryPct,
  };
}

export type ReadinessMissing =
  | 'no_sleep'
  | 'no_quality'
  | 'no_yesterday'
  | 'no_target'
  | 'no_history'
  | 'no_watch'
  | 'no_baseline'
  | 'no_plan';

export interface ReadinessFactorRow {
  code: workout.ReadinessFactorCode;
  counted: boolean;
  /** 0–100 (null when not counted). */
  score: number | null;
  /** Share of today's readiness in % (weights renormalised over the counted factors). */
  sharePct: number | null;
  /** Starting weight in % when every factor is available. */
  baseWeightPct: number;
  impact: workout.ReadinessFactor['impact'] | null;
  /** Numbers behind the factor for the copy (minutes, kcal, g, sets, bpm, %). */
  values: Record<string, number>;
  missing: ReadinessMissing | null;
}

const has = (x: number | null | undefined): x is number => x !== null && x !== undefined && Number.isFinite(x);
const pct = (a: number, b: number): number => (b > 0 ? Math.round((a / b) * 100) : 0);

function valuesOf(code: workout.ReadinessFactorCode, i: workout.ReadinessInput): Record<string, number> {
  switch (code) {
    case 'sleep_duration':
      return has(i.sleepMin) && has(i.sleepTargetMin)
        ? { min: i.sleepMin, target: i.sleepTargetMin, pct: pct(i.sleepMin, i.sleepTargetMin) }
        : {};
    case 'sleep_quality':
      return has(i.sleepQuality) ? { rating: i.sleepQuality } : {};
    case 'kcal_yesterday':
      return has(i.kcalYesterday) && has(i.kcalTargetYesterday)
        ? { kcal: Math.round(i.kcalYesterday), target: Math.round(i.kcalTargetYesterday), pct: pct(i.kcalYesterday, i.kcalTargetYesterday) }
        : {};
    case 'protein_yesterday':
      return has(i.proteinYesterdayG) && has(i.proteinTargetG)
        ? { g: Math.round(i.proteinYesterdayG), target: Math.round(i.proteinTargetG), pct: pct(i.proteinYesterdayG, i.proteinTargetG) }
        : {};
    case 'training_load':
      return has(i.hardSetsLast3Days) && has(i.baselineHardSets3Days)
        ? {
            sets: i.hardSetsLast3Days,
            usual: Math.round(i.baselineHardSets3Days),
            pct: pct(i.hardSetsLast3Days, i.baselineHardSets3Days),
          }
        : {};
    case 'resting_hr':
      return has(i.restingHr) && has(i.restingHrBaseline)
        ? { bpm: Math.round(i.restingHr), usual: Math.round(i.restingHrBaseline), delta: Math.round(i.restingHr - i.restingHrBaseline) }
        : {};
    case 'muscle_recovery':
      return has(i.plannedMusclesRecoveryPct) ? { pct: Math.round(i.plannedMusclesRecoveryPct) } : {};
  }
}

function missingOf(code: workout.ReadinessFactorCode, i: workout.ReadinessInput): ReadinessMissing {
  switch (code) {
    case 'sleep_duration':
      return 'no_sleep';
    case 'sleep_quality':
      return 'no_quality';
    case 'kcal_yesterday':
      return has(i.kcalYesterday) ? 'no_target' : 'no_yesterday';
    case 'protein_yesterday':
      return has(i.proteinYesterdayG) ? 'no_target' : 'no_yesterday';
    case 'training_load':
      return 'no_history';
    case 'resting_hr':
      return has(i.restingHr) ? 'no_baseline' : 'no_watch';
    case 'muscle_recovery':
      return 'no_plan';
  }
}

/** Counted factors first (weakest first, as core sorts them), then the ones without data. */
export function readinessFactorRows(result: workout.ReadinessResult, input: workout.ReadinessInput): ReadinessFactorRow[] {
  const counted = result.factors.map<ReadinessFactorRow>((f) => ({
    code: f.code,
    counted: true,
    score: f.score,
    sharePct: Math.round(f.weight * 100),
    baseWeightPct: Math.round(workout.READINESS_WEIGHTS[f.code] * 100),
    impact: f.impact,
    values: valuesOf(f.code, input),
    missing: null,
  }));
  const seen = new Set(result.factors.map((f) => f.code));
  const missing = READINESS_FACTORS.filter((code) => !seen.has(code)).map<ReadinessFactorRow>((code) => ({
    code,
    counted: false,
    score: null,
    sharePct: null,
    baseWeightPct: Math.round(workout.READINESS_WEIGHTS[code] * 100),
    impact: null,
    values: {},
    missing: missingOf(code, input),
  }));
  return [...counted, ...missing];
}

export type ReadinessConfidence = 'high' | 'medium' | 'low';

/**
 * How much of the full model today's score rests on: the starting weights of the counted
 * factors (all factors = 100 %). ≥ 75 % high, ≥ 45 % medium, otherwise low.
 */
export function readinessCoverage(result: workout.ReadinessResult): { pct: number; counted: number; total: number; confidence: ReadinessConfidence } {
  const share = result.factors.reduce((s, f) => s + workout.READINESS_WEIGHTS[f.code], 0);
  const p = Math.round(share * 100);
  return {
    pct: p,
    counted: result.factors.length,
    total: READINESS_FACTORS.length,
    confidence: p >= 75 ? 'high' : p >= 45 ? 'medium' : 'low',
  };
}
