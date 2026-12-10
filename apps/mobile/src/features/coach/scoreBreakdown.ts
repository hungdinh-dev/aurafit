/**
 * "How is today's score calculated?" (screen 66, COA-01): maps a provisional core result or a
 * closed `daily_scores` row to display rows – points per pillar, sub-criteria, what is still
 * reachable today and one "how to gain more" hint. Points always come from
 * `coach.computeDailyScore` (provisional) or the server row (closed); nothing is re-scored here.
 */
import { coach } from '@aurafit/core';
import type { Tables } from '@aurafit/db';

import { FULL_DAY_MEALS } from './insights';
import { isRecord } from './lib/json';

export type DailyScoreRow = Tables<'daily_scores'>;

export const PILLARS: readonly coach.Pillar[] = ['nutrition', 'sleep', 'training', 'water', 'tasks', 'weight'];

/** Raw values behind a provisional score (closed rows only keep the criteria). */
export interface ScoreFacts {
  mealsLogged: number;
  kcalIn: number;
  kcalTarget: number | null;
  kcalFloor: number | null;
  proteinG: number;
  proteinTargetG: number | null;
  sugarG: number;
  sugarLimitG: number | null;
  sleepMin: number | null;
  sleepTargetMin: number;
  waterMl: number;
  waterTargetMl: number | null;
}

export type ScoreStatus = 'provisional' | 'closed';

/** One day's score in a shape shared by the provisional estimate and a closed row. */
export interface ScoreView {
  status: ScoreStatus;
  localDate: string;
  total: number;
  result: coach.DayResult;
  strictness: coach.Strictness;
  pillars: coach.PillarPoints;
  penaltyPts: number;
  freeDay: coach.FreeDayKind;
  shieldUsed: boolean;
  tasksRedistributed: boolean;
  detail: coach.DailyScoreResult['detail'];
  criteria: coach.ScoreCriteria;
  /** Provisional only. */
  facts: ScoreFacts | null;
  /** Closed only (ISO instant). */
  closedAt: string | null;
}

export function viewFromProvisional(
  localDate: string,
  score: coach.DailyScoreResult,
  freeDay: coach.FreeDayKind,
  facts: ScoreFacts,
): ScoreView {
  return {
    status: 'provisional',
    localDate,
    total: score.total,
    result: score.result,
    strictness: score.strictness,
    pillars: score.pillars,
    penaltyPts: score.penaltyPts,
    freeDay,
    shieldUsed: freeDay === 'shield',
    tasksRedistributed: score.tasksRedistributed,
    detail: score.detail,
    criteria: score.criteria,
    facts,
    closedAt: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Closed rows (`daily_scores`, breakdown written by close-day: record, detail, free_day, …)

const STRICTNESS = new Set<string>(['gentle', 'standard', 'hardcore']);
const RESULTS = new Set<string>(['excellent', 'pass', 'fail']);
const FREE_DAY_KINDS = new Set<string>(['none', 'quota', 'shield', 'excess']);

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);
const boolOrNull = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

function parseCriteria(value: unknown, row: DailyScoreRow): coach.ScoreCriteria {
  const c = isRecord(value) ? value : {};
  return {
    loggedFullDay: bool(c.loggedFullDay),
    kcalInRange: bool(c.kcalInRange),
    proteinMet: bool(c.proteinMet),
    sugarMet: bool(c.sugarMet),
    belowFloor: bool(c.belowFloor),
    sleepMet: bool(c.sleepMet),
    wakeOnTime: boolOrNull(c.wakeOnTime),
    bedtimeOk: boolOrNull(c.bedtimeOk),
    waterMet: bool(c.waterMet, row.water_pts >= coach.PILLAR_MAX.water),
    workoutsScheduled: num(c.workoutsScheduled),
    workoutsCompleted: num(c.workoutsCompleted),
    tasksScheduled: num(c.tasksScheduled),
    tasksCompleted: num(c.tasksCompleted),
    weighed: boolOrNull(c.weighed),
  };
}

function parseDetail(value: unknown, criteria: coach.ScoreCriteria, validFree: boolean): coach.DailyScoreResult['detail'] {
  const d = isRecord(value) ? value : {};
  const n = isRecord(d.nutrition) ? d.nutrition : {};
  const s = isRecord(d.sleep) ? d.sleep : {};
  const P = coach.NUTRITION_PTS;
  // Older rows without `detail`: rebuild the sub-points from the stored criteria.
  return {
    nutrition: {
      logged: num(n.logged, criteria.loggedFullDay ? P.logged : 0),
      kcal: num(n.kcal, criteria.kcalInRange || validFree ? P.kcal : 0),
      protein: num(n.protein, criteria.proteinMet ? P.protein : 0),
      sugar: num(n.sugar, criteria.sugarMet || validFree ? P.sugar : 0),
    },
    sleep: {
      duration: num(s.duration, criteria.sleepMet ? coach.SLEEP_PTS.duration : 0),
      wake: num(s.wake, criteria.wakeOnTime === true ? coach.SLEEP_PTS.wake : 0),
    },
  };
}

/** A closed `daily_scores` row → view (tolerates rows written before `breakdown` was complete). */
export function viewFromClosedRow(row: DailyScoreRow): ScoreView {
  const b = isRecord(row.breakdown) ? row.breakdown : {};
  const record = isRecord(b.record) ? b.record : {};
  const criteria = parseCriteria(record.criteria, row);
  const storedFree = typeof b.free_day === 'string' && FREE_DAY_KINDS.has(b.free_day) ? b.free_day : null;
  const freeDay = (storedFree ??
    (row.is_free_day ? 'quota' : row.penalty_pts > 0 ? 'excess' : 'none')) as coach.FreeDayKind;
  const strictness = (STRICTNESS.has(row.strictness) ? row.strictness : 'standard') as coach.Strictness;
  return {
    status: 'closed',
    localDate: row.local_date,
    total: row.total,
    result: (RESULTS.has(row.result) ? row.result : coach.resultFor(row.total, strictness)) as coach.DayResult,
    strictness,
    pillars: {
      nutrition: row.nutrition_pts,
      sleep: row.sleep_pts,
      training: row.training_pts,
      water: row.water_pts,
      tasks: row.tasks_pts,
      weight: row.weight_pts,
    },
    penaltyPts: row.penalty_pts,
    freeDay,
    shieldUsed: row.shield_used,
    tasksRedistributed: bool(b.tasks_redistributed, criteria.tasksScheduled === 0),
    detail: parseDetail(b.detail, criteria, coach.isValidFreeDay(freeDay)),
    criteria,
    facts: null,
    closedAt: row.closed_at,
  };
}

// ---------------------------------------------------------------------------------------------
// Pillar maxima

/** A day that meets every criterion – its pillars are the maxima. */
function perfectDay(tasksRedistributed: boolean): coach.DailyScoreInput {
  return {
    strictness: 'standard',
    freeDay: 'none',
    nutrition: {
      loggedFullDay: true,
      kcalIn: 2000,
      kcalTarget: 2000,
      kcalFloor: null,
      proteinG: 100,
      proteinTargetG: 100,
      sugarG: 0,
      sugarLimitG: 50,
    },
    sleep: { sleepMin: 480, targetMin: 480 },
    workout: { scheduledSessions: 1, completedSessions: 1 },
    water: { ml: 2000, targetMl: 2000 },
    tasks: tasksRedistributed ? { scheduled: 0, completed: 0 } : { scheduled: 1, completed: 1 },
    weight: { weighInDue: true, weighed: true },
  };
}

const MAXES = {
  normal: coach.computeDailyScore(perfectDay(false)).pillars,
  redistributed: coach.computeDailyScore(perfectDay(true)).pillars,
};

/**
 * Maximum points per pillar as `computeDailyScore` awards them: the nominal 40/20/15/10/10/5, or
 * – without tasks today – the other pillars scaled up so they still add up to 100.
 */
export function pillarMaxes(tasksRedistributed: boolean): coach.PillarPoints {
  return tasksRedistributed ? MAXES.redistributed : MAXES.normal;
}

// ---------------------------------------------------------------------------------------------
// Rows

export type ScoreActionCode = 'log_food' | 'add_water' | 'open_tasks' | 'train' | 'log_sleep' | 'log_weight';

export type ScoreCheckCode = 'logged' | 'kcal' | 'protein' | 'sugar' | 'sleep_duration' | 'sleep_wake';

export interface ScoreCheck {
  code: ScoreCheckCode;
  met: boolean;
  /** Sub-points before redistribution (may be fractional for sleep duration). */
  pts: number;
  max: number;
  /** Passed automatically by a valid free day (kcal, sugar). */
  auto: boolean;
}

export type ScoreReasonCode =
  | 'nutrition_facts'
  | 'nutrition_no_target'
  | 'nutrition_closed'
  | 'sleep_facts'
  | 'sleep_none'
  | 'sleep_closed'
  | 'training_rest'
  | 'training_facts'
  | 'water_facts'
  | 'water_no_target'
  | 'water_closed_met'
  | 'water_closed_short'
  | 'tasks_none'
  | 'tasks_facts'
  | 'weight_not_due'
  | 'weight_done'
  | 'weight_missed';

export type ScoreTipCode =
  | 'full'
  | 'full_rounded'
  | 'nutrition_target'
  | 'nutrition_floor'
  | 'nutrition_log'
  | 'nutrition_kcal_under'
  | 'nutrition_kcal_over'
  | 'nutrition_kcal_range'
  | 'nutrition_protein'
  | 'nutrition_protein_range'
  | 'nutrition_sugar_over'
  | 'nutrition_sugar_range'
  | 'sleep_log'
  | 'sleep_tonight'
  | 'sleep_more'
  | 'sleep_wake'
  | 'training_finish'
  | 'water_more'
  | 'water_target'
  | 'water_more_generic'
  | 'tasks_more'
  | 'tasks_none'
  | 'weight_due';

export interface ScoreRow {
  pillar: coach.Pillar;
  pts: number;
  max: number;
  /** Points still reachable today (0 for closed days or when nothing can change any more). */
  gain: number;
  reason: { code: ScoreReasonCode; params: Record<string, number> };
  tip: { code: ScoreTipCode; params: Record<string, number> };
  action: ScoreActionCode | null;
  checks: ScoreCheck[];
}

/** Rounds up, ignoring floating-point dust (2150 × 0.9 = 1935.0000000000002). */
const ceil = (x: number): number => Math.ceil(x - 1e-6);

const scaleOf = (pillar: coach.Pillar, max: number): number =>
  coach.PILLAR_MAX[pillar] > 0 ? max / coach.PILLAR_MAX[pillar] : 0;

function nutritionRow(view: ScoreView, max: number): ScoreRow {
  const { criteria: c, detail, facts: f } = view;
  const P = coach.NUTRITION_PTS;
  const rules = coach.rulesFor(view.strictness);
  const tolPct = Math.round(rules.kcalTolerance * 100);
  const proteinPct = Math.round(coach.PROTEIN_MET_RATIO * 100);
  const free = coach.isValidFreeDay(view.freeDay);
  const checks: ScoreCheck[] = [
    { code: 'logged', met: c.loggedFullDay, pts: detail.nutrition.logged, max: P.logged, auto: false },
    { code: 'kcal', met: detail.nutrition.kcal > 0, pts: detail.nutrition.kcal, max: P.kcal, auto: free && !c.kcalInRange },
    { code: 'protein', met: c.proteinMet, pts: detail.nutrition.protein, max: P.protein, auto: false },
    { code: 'sugar', met: detail.nutrition.sugar > 0, pts: detail.nutrition.sugar, max: P.sugar, auto: free && !c.sugarMet },
  ];
  const pts = view.pillars.nutrition;
  const hasTarget = f ? f.kcalTarget !== null && f.kcalTarget > 0 : true;
  const kcalMissed = detail.nutrition.kcal === 0;
  const under = !!f && f.kcalTarget !== null && f.kcalIn < f.kcalTarget;

  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  if (!hasTarget) tip = { code: 'nutrition_target', params: {} };
  else if (c.belowFloor && f?.kcalFloor != null) tip = { code: 'nutrition_floor', params: { kcal: Math.ceil(f.kcalFloor) } };
  else if (!c.loggedFullDay) tip = { code: 'nutrition_log', params: { meals: FULL_DAY_MEALS } };
  else if (kcalMissed && f && f.kcalTarget !== null) {
    const low = f.kcalTarget * (1 - rules.kcalTolerance);
    tip = under
      ? { code: 'nutrition_kcal_under', params: { kcal: Math.max(1, ceil(low - f.kcalIn)), pct: tolPct } }
      : { code: 'nutrition_kcal_over', params: { pct: tolPct } };
  } else if (kcalMissed) tip = { code: 'nutrition_kcal_range', params: { pct: tolPct } };
  else if (!c.proteinMet && f && f.proteinTargetG !== null) {
    const need = ceil(coach.PROTEIN_MET_RATIO * f.proteinTargetG - f.proteinG);
    tip = { code: 'nutrition_protein', params: { g: Math.max(1, need), pct: proteinPct } };
  } else if (!c.proteinMet) tip = { code: 'nutrition_protein_range', params: { pct: proteinPct } };
  else if (detail.nutrition.sugar === 0) tip = { code: f ? 'nutrition_sugar_over' : 'nutrition_sugar_range', params: {} };

  // Still reachable today: logging, eating up into the kcal range, protein. Sugar over the limit
  // or kcal over the range cannot be undone.
  let gain = 0;
  if (view.status === 'provisional' && hasTarget) {
    const reach =
      (c.loggedFullDay ? 0 : P.logged) + (kcalMissed && under ? P.kcal : 0) + (c.proteinMet ? 0 : P.protein);
    gain = Math.min(max - pts, Math.round(reach * scaleOf('nutrition', max)));
  }

  const reason: ScoreRow['reason'] = f
    ? hasTarget
      ? { code: 'nutrition_facts', params: { meals: f.mealsLogged, kcal: Math.round(f.kcalIn), target: Math.round(f.kcalTarget ?? 0) } }
      : { code: 'nutrition_no_target', params: {} }
    : { code: 'nutrition_closed', params: { met: checks.filter((k) => k.met).length, of: checks.length } };

  return {
    pillar: 'nutrition',
    pts,
    max,
    gain: Math.max(0, gain),
    reason,
    tip,
    action: gain > 0 ? 'log_food' : null,
    checks,
  };
}

function sleepRow(view: ScoreView, max: number): ScoreRow {
  const { criteria: c, detail, facts: f } = view;
  const pts = view.pillars.sleep;
  const checks: ScoreCheck[] = [
    { code: 'sleep_duration', met: c.sleepMet, pts: detail.sleep.duration, max: coach.SLEEP_PTS.duration, auto: false },
    { code: 'sleep_wake', met: detail.sleep.wake > 0, pts: detail.sleep.wake, max: coach.SLEEP_PTS.wake, auto: false },
  ];
  const notLogged = !!f && f.sleepMin === null;
  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  if (notLogged) tip = { code: 'sleep_log', params: {} };
  else if (!c.sleepMet) tip = f ? { code: 'sleep_tonight', params: { min: f.sleepTargetMin } } : { code: 'sleep_more', params: {} };
  else if (detail.sleep.wake === 0) tip = { code: 'sleep_wake', params: { min: coach.WAKE_TOLERANCE_MIN } };
  // Last night cannot change – only logging a missing night still adds points.
  const gain = view.status === 'provisional' && notLogged ? max - pts : 0;
  const reason: ScoreRow['reason'] = f
    ? f.sleepMin === null
      ? { code: 'sleep_none', params: {} }
      : { code: 'sleep_facts', params: { min: f.sleepMin, target: f.sleepTargetMin } }
    : { code: 'sleep_closed', params: { met: checks.filter((k) => k.met).length, of: checks.length } };
  return { pillar: 'sleep', pts, max, gain: Math.max(0, gain), reason, tip, action: gain > 0 ? 'log_sleep' : null, checks };
}

function trainingRow(view: ScoreView, max: number): ScoreRow {
  const { workoutsScheduled: scheduled, workoutsCompleted: done } = view.criteria;
  const pts = view.pillars.training;
  const open = scheduled > done;
  const gain = view.status === 'provisional' && open ? max - pts : 0;
  return {
    pillar: 'training',
    pts,
    max,
    gain: Math.max(0, gain),
    reason: scheduled > 0 ? { code: 'training_facts', params: { done, scheduled } } : { code: 'training_rest', params: {} },
    tip: open ? { code: 'training_finish', params: { left: scheduled - done } } : { code: 'full', params: {} },
    action: gain > 0 ? 'train' : null,
    checks: [],
  };
}

function waterRow(view: ScoreView, max: number): ScoreRow {
  const f = view.facts;
  const pts = view.pillars.water;
  const hasTarget = !f || (f.waterTargetMl !== null && f.waterTargetMl > 0);
  const short = pts < max;
  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  let action: ScoreActionCode | null = null;
  let gain = 0;
  if (!hasTarget) {
    tip = { code: 'water_target', params: {} };
    action = view.status === 'provisional' ? 'log_weight' : null;
  } else if (short && f && f.waterTargetMl !== null) {
    tip = { code: 'water_more', params: { ml: Math.max(0, Math.round(f.waterTargetMl - f.waterMl)) } };
    gain = view.status === 'provisional' ? max - pts : 0;
    action = gain > 0 ? 'add_water' : null;
  } else if (short) tip = { code: 'water_more_generic', params: {} };
  const reason: ScoreRow['reason'] = f
    ? hasTarget
      ? { code: 'water_facts', params: { ml: f.waterMl, target: f.waterTargetMl ?? 0 } }
      : { code: 'water_no_target', params: {} }
    : { code: view.criteria.waterMet ? 'water_closed_met' : 'water_closed_short', params: {} };
  return { pillar: 'water', pts, max, gain: Math.max(0, gain), reason, tip, action, checks: [] };
}

function tasksRow(view: ScoreView, max: number): ScoreRow {
  const { tasksScheduled: total, tasksCompleted: done } = view.criteria;
  const pts = view.pillars.tasks;
  if (view.tasksRedistributed) {
    return {
      pillar: 'tasks',
      pts,
      max,
      gain: 0,
      reason: { code: 'tasks_none', params: {} },
      tip: { code: 'tasks_none', params: {} },
      action: null,
      checks: [],
    };
  }
  const open = done < total;
  const gain = view.status === 'provisional' && open ? max - pts : 0;
  return {
    pillar: 'tasks',
    pts,
    max,
    gain: Math.max(0, gain),
    reason: { code: 'tasks_facts', params: { done, total } },
    tip: open ? { code: 'tasks_more', params: { left: total - done } } : { code: 'full', params: {} },
    action: gain > 0 ? 'open_tasks' : null,
    checks: [],
  };
}

function weightRow(view: ScoreView, max: number): ScoreRow {
  const weighed = view.criteria.weighed;
  const pts = view.pillars.weight;
  const due = weighed === false;
  const gain = view.status === 'provisional' && due ? max - pts : 0;
  return {
    pillar: 'weight',
    pts,
    max,
    gain: Math.max(0, gain),
    reason: {
      code: weighed === null ? 'weight_not_due' : weighed ? 'weight_done' : 'weight_missed',
      params: {},
    },
    tip: due ? { code: 'weight_due', params: {} } : { code: 'full', params: {} },
    action: gain > 0 ? 'log_weight' : null,
    checks: [],
  };
}

/**
 * One row per pillar, in the order of the design (nutrition, sleep, training, water, tasks, weight).
 * Redistributed points are rounded so the parts add up to the total, so a pillar whose criteria
 * are all met can sit 1 point under its maximum – its hint says so instead of a plain "full".
 */
export function buildScoreRows(view: ScoreView): ScoreRow[] {
  const maxes = pillarMaxes(view.tasksRedistributed);
  const rows: ScoreRow[] = [
    nutritionRow(view, maxes.nutrition),
    sleepRow(view, maxes.sleep),
    trainingRow(view, maxes.training),
    waterRow(view, maxes.water),
    tasksRow(view, maxes.tasks),
    weightRow(view, maxes.weight),
  ];
  return rows.map((r): ScoreRow =>
    r.tip.code === 'full' && r.pts < r.max ? { ...r, tip: { code: 'full_rounded', params: { pts: r.pts, max: r.max } } } : r,
  );
}

export interface ScoreHeadline {
  passThreshold: number;
  excellentThreshold: number;
  /** Points missing to keep the streak (0 when passing). */
  toPass: number;
  toExcellent: number;
  /** Points still reachable today (capped so the total stays ≤ 100). */
  canGain: number;
}

export function scoreHeadline(view: ScoreView, rows: readonly ScoreRow[]): ScoreHeadline {
  const rules = coach.rulesFor(view.strictness);
  const gains = rows.reduce((s, r) => s + r.gain, 0);
  return {
    passThreshold: rules.passThreshold,
    excellentThreshold: rules.excellentThreshold,
    toPass: Math.max(0, rules.passThreshold - view.total),
    toExcellent: Math.max(0, rules.excellentThreshold - view.total),
    canGain: Math.max(0, Math.min(100 - view.total, gains)),
  };
}
