/**
 * "How is today's score calculated?" (screen 66, COA-01): maps a provisional core result or a
 * closed `daily_scores` row to display rows – points per pillar, sub-criteria, what is still
 * reachable today and one "how to gain more" hint. Points always come from
 * `coach.computeDailyScore` (provisional) or the server row (closed); nothing is re-scored here.
 */
import { coach } from '@aurafit/core';
import type { Tables } from '@aurafit/db';

import { isRecord } from './lib/json';

export type DailyScoreRow = Tables<'daily_scores'>;

export const PILLARS: readonly coach.Pillar[] = ['nutrition', 'sleep', 'training', 'water', 'tasks', 'weight'];

export type ScoreStatus = 'provisional' | 'closed';

/** One day's score in a shape shared by the provisional estimate and a closed row. */
export interface ScoreView {
  status: ScoreStatus;
  localDate: string;
  /** `null` = the day has no score (`incomplete`: no food logged, or no target to compare with). */
  total: number | null;
  result: coach.DayResult;
  strictness: coach.Strictness;
  pillars: coach.PillarPoints;
  penaltyPts: number;
  freeDay: coach.FreeDayKind;
  shieldUsed: boolean;
  tasksRedistributed: boolean;
  /** Pillars nobody logged, left out of the score. `null` on days closed before this was stored. */
  missing: readonly coach.Pillar[] | null;
  /** Share of the points that rest on logged data, 0–100; `null` when it was not stored. */
  coveragePct: number | null;
  /** The day lies in a rest period, where the streak is held anyway (closed days only). */
  restMode: boolean;
  detail: coach.DailyScoreResult['detail'];
  criteria: coach.ScoreCriteria;
  /** Provisional only: closed rows keep just the criteria. */
  facts: coach.DayFacts | null;
  /** Closed only (ISO instant). */
  closedAt: string | null;
}

export function viewFromProvisional(
  localDate: string,
  score: coach.DailyScoreResult,
  freeDay: coach.FreeDayKind,
  facts: coach.DayFacts,
): ScoreView {
  return {
    status: 'provisional',
    localDate,
    total: score.result === 'incomplete' ? null : score.total,
    result: score.result,
    strictness: score.strictness,
    pillars: score.pillars,
    penaltyPts: score.penaltyPts,
    freeDay,
    shieldUsed: freeDay === 'shield',
    tasksRedistributed: score.tasksRedistributed,
    missing: score.missing,
    coveragePct: score.coveragePct,
    restMode: false,
    detail: score.detail,
    criteria: score.criteria,
    facts,
    closedAt: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Closed rows (`daily_scores`, breakdown written by close-day: record, detail, free_day, …)

const STRICTNESS = new Set<string>(['gentle', 'standard', 'hardcore']);
const RESULTS = new Set<string>(['excellent', 'pass', 'fail', 'incomplete']);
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
  const missing = Array.isArray(record.missing) ? PILLARS.filter((p) => (record.missing as unknown[]).includes(p)) : null;
  const result = (
    RESULTS.has(row.result) ? row.result : coach.resultFor(row.total, strictness, missing ?? [])
  ) as coach.DayResult;
  return {
    status: 'closed',
    localDate: row.local_date,
    total: result === 'incomplete' ? null : row.total,
    result,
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
    missing,
    coveragePct: typeof b.coverage_pct === 'number' && Number.isFinite(b.coverage_pct) ? b.coverage_pct : null,
    restMode: record.restMode === true,
    detail: parseDetail(b.detail, criteria, coach.isValidFreeDay(freeDay)),
    criteria,
    facts: null,
    closedAt: row.closed_at,
  };
}

/** What a closed ⭐ day gave: a fragment, the shield it completed, or nothing (rest day, full wallet). */
export function fragmentReward(row: DailyScoreRow): 'fragment' | 'shield' | null {
  const events: unknown[] = isRecord(row.breakdown) && Array.isArray(row.breakdown.events) ? row.breakdown.events : [];
  const reward = events.filter(isRecord).find((e) => e.source === 'excellent_day');
  if (reward?.type === 'shield_earned') return 'shield';
  return reward?.type === 'shield_fragment_earned' ? 'fragment' : null;
}

// ---------------------------------------------------------------------------------------------
// What is not known about a day

/** "Độ đầy đủ" next to a score: only below 100 %, and only on days that stored it. */
export function shownCoverage(view: ScoreView): number | null {
  return view.total !== null && view.coveragePct !== null && view.coveragePct < 100 ? view.coveragePct : null;
}

export type MissingPart = Exclude<coach.Pillar, 'nutrition' | 'training' | 'tasks'>;

/** What to log for `pillars`. Water has no target without a weigh-in, so that one is named too. */
function partsToLog(view: ScoreView, pillars: readonly coach.Pillar[]): MissingPart[] {
  const f = view.facts;
  const parts = pillars.flatMap((p): coach.Pillar[] => {
    if (p !== 'water' || !f || f.waterTargetMl !== null) return [p];
    return f.waterMl > 0 ? ['weight'] : ['water', 'weight'];
  });
  return (['sleep', 'water', 'weight'] as const).filter((p) => parts.includes(p));
}

/** Parts to name after "Chưa ghi". */
export function missingParts(view: ScoreView): MissingPart[] {
  return partsToLog(view, view.missing ?? []);
}

export type ExcellentStatus =
  | { kind: 'reached' }
  /** The points are there; the day counts once these are logged (`coach.EXCELLENT_NEEDS`). */
  | { kind: 'log_first'; parts: MissingPart[] }
  | { kind: 'points_left'; points: number };

/** Where a day stands towards ⭐: the result decides, not the points alone. `null` without a score. */
export function excellentStatus(view: ScoreView): ExcellentStatus | null {
  if (view.total === null) return null;
  if (view.result === 'excellent') return { kind: 'reached' };
  const points = coach.rulesFor(view.strictness).excellentThreshold - view.total;
  if (points > 0) return { kind: 'points_left', points };
  const parts = partsToLog(view, (view.missing ?? []).filter((p) => coach.EXCELLENT_NEEDS.includes(p)));
  return parts.length > 0 ? { kind: 'log_first', parts } : null;
}

export type NoScoreReason = 'first_meal' | 'no_target' | 'log_late' | 'logged_late' | 'logged_too_late' | 'nothing_logged';

/**
 * Why a day has no score, for the one line that stands in for it; `null` when it has one.
 * `now` = what the day holds at this moment: late food only reaches a closed row the next night.
 */
export function noScoreReason(
  view: ScoreView,
  today: string,
  now: Pick<coach.DayFacts, 'kcalIn' | 'target'>,
): NoScoreReason | null {
  if (view.total !== null) return null;
  const hasFood = now.kcalIn > 0;
  if (hasFood && now.target === null) return 'no_target';
  if (view.status === 'provisional') return 'first_meal';
  const canLog = today <= coach.lateLogDeadline(view.localDate);
  if (hasFood) return canLog ? 'logged_late' : 'logged_too_late';
  return canLog && !view.restMode ? 'log_late' : 'nothing_logged';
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
  | 'not_logged'
  | 'nutrition_none'
  | 'nutrition_late'
  | 'nutrition_too_late'
  | 'nutrition_facts'
  | 'nutrition_no_target'
  | 'nutrition_closed'
  | 'sleep_facts'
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
  /** 0 = this part is not scored today (nothing logged, no task). */
  max: number;
  /** Points still reachable today (0 for closed days or when nothing can change any more). */
  gain: number;
  reason: { code: ScoreReasonCode; params: Record<string, number> };
  tip: { code: ScoreTipCode; params: Record<string, number> } | null;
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
  const target = f?.target ?? null;
  const kcalMissed = detail.nutrition.kcal === 0;
  const under = !!f && target !== null && f.kcalIn < target.kcal;

  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  if (c.belowFloor && f?.kcalFloor != null) tip = { code: 'nutrition_floor', params: { kcal: Math.ceil(f.kcalFloor) } };
  else if (!c.loggedFullDay) tip = { code: 'nutrition_log', params: { meals: coach.MIN_MEALS_FOR_FULL_DAY } };
  else if (kcalMissed && f && target !== null) {
    const low = target.kcal * (1 - rules.kcalTolerance);
    tip = under
      ? { code: 'nutrition_kcal_under', params: { kcal: Math.max(1, ceil(low - f.kcalIn)), pct: tolPct } }
      : { code: 'nutrition_kcal_over', params: { pct: tolPct } };
  } else if (kcalMissed) tip = { code: 'nutrition_kcal_range', params: { pct: tolPct } };
  else if (!c.proteinMet && f && target !== null) {
    const need = ceil(coach.PROTEIN_MET_RATIO * target.proteinG - f.proteinG);
    tip = { code: 'nutrition_protein', params: { g: Math.max(1, need), pct: proteinPct } };
  } else if (!c.proteinMet) tip = { code: 'nutrition_protein_range', params: { pct: proteinPct } };
  else if (detail.nutrition.sugar === 0) tip = { code: f ? 'nutrition_sugar_over' : 'nutrition_sugar_range', params: {} };

  // Still reachable today: logging, eating up into the kcal range, protein. Sugar over the limit
  // or kcal over the range cannot be undone.
  let gain = 0;
  if (view.status === 'provisional') {
    const reach =
      (c.loggedFullDay ? 0 : P.logged) + (kcalMissed && under ? P.kcal : 0) + (c.proteinMet ? 0 : P.protein);
    gain = Math.min(max - pts, Math.round(reach * scaleOf('nutrition', max)));
  }

  const reason: ScoreRow['reason'] = f
    ? { code: 'nutrition_facts', params: { meals: f.mealsLogged, kcal: Math.round(f.kcalIn), target: Math.round(target?.kcal ?? 0) } }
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
  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  if (!c.sleepMet) tip = f ? { code: 'sleep_tonight', params: { min: f.sleepTargetMin } } : { code: 'sleep_more', params: {} };
  else if (detail.sleep.wake === 0) tip = { code: 'sleep_wake', params: { min: coach.WAKE_TOLERANCE_MIN } };
  const reason: ScoreRow['reason'] = f
    ? { code: 'sleep_facts', params: { min: f.sleepMin ?? 0, target: f.sleepTargetMin } }
    : { code: 'sleep_closed', params: { met: checks.filter((k) => k.met).length, of: checks.length } };
  // Last night cannot change any more, so nothing is left to gain.
  return { pillar: 'sleep', pts, max, gain: 0, reason, tip, action: null, checks };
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
  const short = pts < max;
  let tip: ScoreRow['tip'] = { code: 'full', params: {} };
  let action: ScoreActionCode | null = null;
  let gain = 0;
  if (short && f && f.waterTargetMl !== null) {
    tip = { code: 'water_more', params: { ml: Math.max(0, Math.round(f.waterTargetMl - f.waterMl)) } };
    gain = view.status === 'provisional' ? max - pts : 0;
    action = gain > 0 ? 'add_water' : null;
  } else if (short) tip = { code: 'water_more_generic', params: {} };
  const reason: ScoreRow['reason'] = f
    ? { code: 'water_facts', params: { ml: f.waterMl, target: f.waterTargetMl ?? 0 } }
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
  return {
    pillar: 'weight',
    pts: view.pillars.weight,
    max,
    gain: 0,
    reason: {
      // A missed weigh-in only shows on days closed before it was left out of the score.
      code: weighed === null ? 'weight_not_due' : weighed ? 'weight_done' : 'weight_missed',
      params: {},
    },
    tip: { code: weighed === false ? 'weight_due' : 'full', params: {} },
    action: null,
    checks: [],
  };
}

/** Food logged after the day was closed: the food row says what the headline says, not "nothing logged". */
const LATE_FOOD: Partial<Record<NoScoreReason, ScoreReasonCode>> = {
  logged_late: 'nutrition_late',
  logged_too_late: 'nutrition_too_late',
  no_target: 'nutrition_no_target',
};

/** A part without data: left out of the score, so it shows no points and none are lost. */
function missingRow(view: ScoreView, pillar: coach.Pillar, why: NoScoreReason | null): ScoreRow {
  const f = view.facts;
  const row = (
    reason: ScoreReasonCode,
    tip: ScoreRow['tip'] = null,
    action: ScoreActionCode | null = null,
  ): ScoreRow => ({ pillar, pts: 0, max: 0, gain: 0, reason: { code: reason, params: {} }, tip, action, checks: [] });
  if (pillar === 'nutrition') {
    if (!f) return row((why && LATE_FOOD[why]) ?? 'nutrition_none');
    const hasFood = f.kcalIn > 0;
    return row(
      hasFood ? 'nutrition_no_target' : 'nutrition_none',
      f.target === null
        ? { code: 'nutrition_target', params: {} }
        : { code: 'nutrition_log', params: { meals: coach.MIN_MEALS_FOR_FULL_DAY } },
      hasFood ? null : 'log_food',
    );
  }
  if (!f) return row('not_logged');
  if (pillar === 'sleep') return row('not_logged', null, 'log_sleep');
  if (pillar === 'weight') return row('not_logged', { code: 'weight_due', params: {} }, 'log_weight');
  return f.waterTargetMl === null
    ? row('water_no_target', { code: 'water_target', params: {} }, 'log_weight')
    : row('not_logged', null, 'add_water');
}

const ROW_OF: Readonly<Record<coach.Pillar, (view: ScoreView, max: number) => ScoreRow>> = {
  nutrition: nutritionRow,
  sleep: sleepRow,
  training: trainingRow,
  water: waterRow,
  tasks: tasksRow,
  weight: weightRow,
};

/**
 * One row per pillar, in the order of the design (nutrition, sleep, training, water, tasks, weight).
 * Maxima are the ones the score was built with: a part without data gives its points to the others.
 * Points and maxima are rounded so each adds up, so a pillar whose criteria are all met can sit
 * 1 point under its maximum – its hint says so instead of a plain "full" – or 1 above (raised here).
 * `why` = `noScoreReason` of the same day, so a row never contradicts the headline.
 */
export function buildScoreRows(view: ScoreView, why: NoScoreReason | null = null): ScoreRow[] {
  const missing = view.missing ?? [];
  const maxes = view.total === null ? coach.PILLAR_MAX : coach.pillarMaxes(view.tasksRedistributed ? [...missing, 'tasks'] : missing);
  return PILLARS.map((p): ScoreRow => {
    if (missing.includes(p)) return missingRow(view, p, why);
    const r = ROW_OF[p](view, p === 'tasks' && view.tasksRedistributed ? 0 : Math.max(maxes[p], view.pillars[p]));
    // Without a score there is nothing to add points to yet; the way to log a part stays.
    if (view.total === null) return { ...r, gain: 0 };
    return r.tip?.code === 'full' && r.pts < r.max ? { ...r, tip: { code: 'full_rounded', params: { pts: r.pts, max: r.max } } } : r;
  });
}

export interface ScoreHeadline {
  passThreshold: number;
  excellentThreshold: number;
  /** Points missing to keep the streak (0 when passing); `null` while the day has no score. */
  toPass: number | null;
  /** Points still reachable today (capped so the total stays ≤ 100). */
  canGain: number;
}

export function scoreHeadline(view: ScoreView, rows: readonly ScoreRow[]): ScoreHeadline {
  const rules = coach.rulesFor(view.strictness);
  const gains = rows.reduce((s, r) => s + r.gain, 0);
  const { total } = view;
  return {
    passThreshold: rules.passThreshold,
    excellentThreshold: rules.excellentThreshold,
    toPass: total === null ? null : Math.max(0, rules.passThreshold - total),
    canGain: total === null ? 0 : Math.max(0, Math.min(100 - total, gains)),
  };
}
