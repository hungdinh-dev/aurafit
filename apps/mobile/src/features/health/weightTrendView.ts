import { health, nutrition, time } from '@aurafit/core';

/**
 * Xu hướng cân nặng (PRG-08, WeightTrend board) – pure numbers behind the page: the daily series
 * with gaps, 7 / 30-day change on the trend, the 14-day rate against the 0.5–1 %/week band, the
 * distance and ETA to the goal (core `projectGoalDate`), the plan line, weekly rows and the short
 * insight. The trend is core's EMA ("cân xu hướng", α = `health.TREND_SMOOTHING`). No React, no I/O.
 */

type LocalDate = string;

/** Fewer weigh-in days than this → no trend (few-data state). */
export const MIN_TREND_WEIGH_INS = 3;
/** Window of the rate ("Tốc độ tính trên 2 tuần gần nhất") and of the stale check. */
export const RATE_WINDOW_DAYS = 14;
/** Shortest span the rate is computed over. */
export const MIN_RATE_SPAN_DAYS = 7;
/** A run of this many days without a weigh-in breaks the trend line. */
export const GAP_BREAK_DAYS = 3;
/** Healthy loss band, % of body weight per week. */
export const HEALTHY_BAND_PCT = { min: 0.5, max: 1 } as const;
/** The rate bar spans 0 … this many %/week (the band sits in its middle third). */
export const BAND_SCALE_MAX_PCT = 1.5;
/** |rate| below this (kg/week) counts as flat – same threshold as the ETA. */
export const FLAT_KG_PER_WEEK = nutrition.MIN_RATE_KG_PER_WEEK;
/** Weekly rows shown ("Theo tuần"). */
export const WEEK_ROWS = 6;
/** ETA within this many days of the target date counts as on plan. */
export const ON_PLAN_DAYS = 7;
/** Days of weigh-ins the page reads: 1 year + the weekly rows before it. */
export const WEIGHT_FETCH_DAYS = 365 + 7 * (WEEK_ROWS + 1);

export type Direction = 'down' | 'up' | 'flat';
/** good = towards the goal (or losing without one) · warn = away from it · neutral = flat / unknown. */
export type Tone = 'good' | 'warn' | 'neutral';

export type DayPoint = {
  date: LocalDate;
  /** Scale weight that day (mean of the day's weigh-ins, 1 decimal), null when not weighed. */
  weightKg: number | null;
  /** Trend that day, null inside a gap of ≥ `GAP_BREAK_DAYS` days (the line breaks there). */
  trendKg: number | null;
};

export type Change = { kg: number; pct: number; fromDate: LocalDate; fromKg: number; tone: Tone };

export type WeightGoalInput = {
  targetKg: number | null;
  /** `goals.target_date` (deadline), if any. */
  targetDate: LocalDate | null;
  /** `goals.effective_from`: where the plan line starts. */
  startDate: LocalDate | null;
  /** Planned rate, signed kg/week (negative = losing), null when the plan is unknown. */
  plannedKgPerWeek: number | null;
};

export type GoalView = {
  targetKg: number;
  /** |trend − target|, 1 decimal. */
  remainingKg: number;
  /** Goal direction from today's trend. */
  towards: 'down' | 'up';
  eta: nutrition.EtaResult;
  targetDate: LocalDate | null;
  /** ETA − target date (days, + = late), null without both. */
  delayDays: number | null;
  tone: Tone;
};

export type PlanLine = { from: LocalDate; fromKg: number; to: LocalDate; toKg: number };

export type WeekRow = {
  start: LocalDate;
  end: LocalDate;
  current: boolean;
  /** One flag per day Monday → Sunday: weighed that day. */
  days: boolean[];
  count: number;
  /** Mean scale weight, 1 decimal. */
  avgKg: number | null;
  /** Change vs the previous week's rounded mean, 1 decimal. */
  changeKg: number | null;
  tone: Tone;
};

export type InsightKey =
  | 'few'
  | 'stale'
  | 'flat'
  | 'upStreak'
  | 'upWeek'
  | 'awayDown'
  | 'reached'
  | 'onPlan'
  | 'onPlanLate'
  | 'behind'
  | 'ahead'
  | 'eta'
  | 'steady';

export type Insight = {
  key: InsightKey;
  /** ETA date (`onPlan`, `behind`, `ahead`, `eta`). */
  date?: LocalDate;
  /** Weeks late (`behind`) or rising (`upStreak`). */
  weeks?: number;
  /** Weekly changes, oldest first (`upStreak`). */
  changes?: number[];
};

export type WeightView = {
  today: LocalDate;
  /** Days with at least one weigh-in. */
  count: number;
  /** Weigh-in days in the last 14 days. */
  recentCount: number;
  hasTrend: boolean;
  /** Trend exists but fewer than 3 weigh-ins in the last 14 days: shown with a note, no rate. */
  stale: boolean;
  first: LocalDate | null;
  last: { date: LocalDate; weightKg: number } | null;
  /** From the first weigh-in to today (empty without weigh-ins). */
  days: DayPoint[];
  trendKg: number | null;
  change7: Change | null;
  change30: Change | null;
  rateKgPerWeek: number | null;
  /** Signed % of the trend per week. */
  ratePctPerWeek: number | null;
  direction: Direction | null;
  tone: Tone;
  /** Rate against the healthy band: position 0…1 on the 0–1.5 % bar. */
  band: { inBand: boolean; position: number; tone: Tone } | null;
  goal: GoalView | null;
  plan: PlanLine | null;
  weeks: WeekRow[];
  insight: Insight;
};

const round1 = (x: number): number => Math.round(x * 10) / 10;
const round2 = (x: number): number => Math.round(x * 100) / 100;

export function directionOf(kgPerWeek: number): Direction {
  return kgPerWeek <= -FLAT_KG_PER_WEEK ? 'down' : kgPerWeek >= FLAT_KG_PER_WEEK ? 'up' : 'flat';
}

/** Tone of a change: towards the goal direction (losing when there is no goal) is good. */
export function toneOf(change: number, towards: 'down' | 'up' = 'down', threshold = 0.05): Tone {
  if (Math.abs(change) < threshold) return 'neutral';
  return (change < 0) === (towards === 'down') ? 'good' : 'warn';
}

/**
 * Daily series from the first weigh-in to `today`: scale weight (or null) and the EMA trend, with
 * the trend hidden inside every run of ≥ `GAP_BREAK_DAYS` days without a weigh-in.
 */
export function daySeries(weighIns: readonly health.WeighIn[], today: LocalDate): DayPoint[] {
  const trend = health.weightTrend(weighIns, { until: today });
  const out: DayPoint[] = trend.filter((p) => time.compareDates(p.date, today) <= 0).map((p) => ({
    date: p.date,
    weightKg: p.weightKg,
    trendKg: p.trendKg,
  }));
  let i = 0;
  while (i < out.length) {
    if (out[i]!.weightKg != null) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && out[j]!.weightKg == null) j++;
    if (j - i >= GAP_BREAK_DAYS) for (let k = i; k < j; k++) out[k]!.trendKg = null;
    i = j;
  }
  return out;
}

/** Trend on `date` (carried forward, ignoring the gap break), null before the first weigh-in. */
function trendAt(points: readonly health.TrendPoint[], date: LocalDate): number | null {
  return health.trendOn(points, date);
}

/** Weekly rows (Monday → Sunday), newest first; the change uses the rounded means. */
export function weekRows(weighIns: readonly health.WeighIn[], today: LocalDate, rows = WEEK_ROWS): WeekRow[] {
  const byDate = new Map(health.dailyWeights(weighIns).map((d) => [d.date, d.weightKg]));
  const monday = time.startOfWeek(today);
  const weeks = Array.from({ length: rows + 1 }, (_, k) => {
    const start = time.addDays(monday, -7 * k);
    const dates = Array.from({ length: 7 }, (_, d) => time.addDays(start, d));
    const vals = dates.flatMap((d) => (byDate.has(d) && time.compareDates(d, today) <= 0 ? [byDate.get(d)!] : []));
    return {
      start,
      end: dates[6]!,
      current: k === 0,
      days: dates.map((d) => byDate.has(d) && time.compareDates(d, today) <= 0),
      count: vals.length,
      avgKg: vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null,
    };
  });
  return weeks.slice(0, rows).map((w, k) => {
    const prev = weeks[k + 1]!;
    const changeKg = w.avgKg != null && prev.avgKg != null ? round1(w.avgKg - prev.avgKg) : null;
    return { ...w, changeKg, tone: changeKg == null ? 'neutral' : toneOf(changeKg) };
  });
}

/** Plan line from the goal start (trend there) to the target at the target date or planned pace. */
export function planLine(
  trend: readonly health.TrendPoint[],
  goal: WeightGoalInput | null,
  first: LocalDate | null,
): PlanLine | null {
  if (!goal || goal.targetKg == null || !goal.startDate || !first) return null;
  const from = time.maxDate(goal.startDate, first);
  const fromKg = trendAt(trend, from);
  if (fromKg == null) return null;
  const dist = goal.targetKg - fromKg;
  let to: LocalDate | null = goal.targetDate;
  if (!to && goal.plannedKgPerWeek != null && Math.abs(goal.plannedKgPerWeek) >= FLAT_KG_PER_WEEK && Math.sign(dist) === Math.sign(goal.plannedKgPerWeek)) {
    to = time.addDays(from, Math.ceil((dist / goal.plannedKgPerWeek) * 7));
  }
  if (!to || time.compareDates(to, from) <= 0) return null;
  return { from, fromKg: round2(fromKg), to, toKg: goal.targetKg };
}

/** Plan weight on `date` (linear), null outside the line. */
export function planKgOn(plan: PlanLine | null, date: LocalDate): number | null {
  if (!plan || time.compareDates(date, plan.from) < 0) return null;
  const span = time.diffDays(plan.from, plan.to);
  const t = Math.min(1, time.diffDays(plan.from, date) / span);
  return plan.fromKg + (plan.toKg - plan.fromKg) * t;
}

function insightOf(v: Omit<WeightView, 'insight'>): Insight {
  if (!v.hasTrend) return { key: 'few' };
  if (v.stale || v.direction == null) return { key: 'stale' };
  const towards = v.goal?.towards ?? 'down';
  if (v.goal?.eta.status === 'reached') return { key: 'reached' };
  if (v.direction === 'flat') return { key: 'flat' };
  if (v.direction === 'up' && towards === 'down') {
    let streak = 0;
    for (const w of v.weeks) {
      if (w.changeKg != null && w.changeKg > 0.05) streak++;
      else break;
    }
    return streak >= 2
      ? { key: 'upStreak', weeks: streak, changes: v.weeks.slice(0, streak).reverse().map((w) => w.changeKg!) }
      : { key: 'upWeek' };
  }
  if (v.direction === 'down' && towards === 'up') return { key: 'awayDown' };
  const g = v.goal;
  if (g && g.eta.status === 'on_track' && g.eta.date) {
    if (g.delayDays == null) return { key: 'eta', date: g.eta.date };
    if (Math.abs(g.delayDays) <= ON_PLAN_DAYS) return { key: g.delayDays > 0 ? 'onPlanLate' : 'onPlan', date: g.eta.date };
    if (g.delayDays > 0) return { key: 'behind', date: g.eta.date, weeks: Math.max(1, Math.round(g.delayDays / 7)) };
    return { key: 'ahead', date: g.eta.date };
  }
  return { key: 'steady' };
}

/** Everything the page shows, from the weigh-ins, today and the goal. */
export function weightView(weighIns: readonly health.WeighIn[], today: LocalDate, goalInput: WeightGoalInput | null = null): WeightView {
  const daily = health.dailyWeights(weighIns).filter((d) => time.compareDates(d.date, today) <= 0);
  const trend = health.weightTrend(daily, { until: today });
  const days = daySeries(daily, today);
  const count = daily.length;
  const recentFrom = time.addDays(today, -(RATE_WINDOW_DAYS - 1));
  const recentCount = daily.filter((d) => time.compareDates(d.date, recentFrom) >= 0).length;
  const hasTrend = count >= MIN_TREND_WEIGH_INS;
  const stale = hasTrend && recentCount < MIN_TREND_WEIGH_INS;
  const first = daily[0]?.date ?? null;
  const lastDay = daily.at(-1);
  const last = lastDay ? { date: lastDay.date, weightKg: round1(lastDay.weightKg) } : null;
  const trendKg = hasTrend ? trendAt(trend, today) : null;

  // Goal direction: from today's trend (or the last scale reading) to the target.
  const nowKg = trendKg ?? last?.weightKg ?? null;
  const targetKg = goalInput?.targetKg ?? null;
  const towards: 'down' | 'up' = targetKg != null && nowKg != null && targetKg > nowKg ? 'up' : 'down';

  const change = (back: number): Change | null => {
    if (trendKg == null) return null;
    const fromDate = time.addDays(today, -back);
    const fromKg = first && time.compareDates(first, fromDate) <= 0 ? trendAt(trend, fromDate) : null;
    if (fromKg == null) return null;
    const kg = round2(trendKg - fromKg);
    return { kg, pct: round2((kg / fromKg) * 100), fromDate, fromKg: round2(fromKg), tone: toneOf(kg, towards) };
  };

  let rateKgPerWeek: number | null = null;
  if (trendKg != null && !stale && first) {
    const from = time.maxDate(time.addDays(today, -RATE_WINDOW_DAYS), first);
    const span = time.diffDays(from, today);
    const fromKg = trendAt(trend, from);
    if (span >= MIN_RATE_SPAN_DAYS && fromKg != null) rateKgPerWeek = Math.round(((trendKg - fromKg) / span) * 7 * 1000) / 1000;
  }
  const ratePctPerWeek = rateKgPerWeek != null && trendKg ? round2((rateKgPerWeek / trendKg) * 100) : null;
  const direction = rateKgPerWeek == null ? null : directionOf(rateKgPerWeek);
  const tone: Tone = direction == null || direction === 'flat' ? 'neutral' : direction === towards ? 'good' : 'warn';

  let band: WeightView['band'] = null;
  if (ratePctPerWeek != null && direction != null) {
    const pct = Math.abs(ratePctPerWeek);
    const losing = direction === 'down';
    const inBand = losing && pct >= HEALTHY_BAND_PCT.min && pct <= HEALTHY_BAND_PCT.max;
    const bandTone: Tone =
      direction === 'flat' ? 'neutral' : direction !== towards ? 'warn' : !losing ? 'good' : inBand ? 'good' : pct > HEALTHY_BAND_PCT.max ? 'warn' : 'neutral';
    band = { inBand, position: losing ? Math.min(1, pct / BAND_SCALE_MAX_PCT) : 0, tone: bandTone };
  }

  let goal: GoalView | null = null;
  if (targetKg != null && nowKg != null && trendKg != null) {
    const planned =
      goalInput?.plannedKgPerWeek != null && goalInput.plannedKgPerWeek !== 0
        ? goalInput.plannedKgPerWeek
        : // Unknown plan: only its direction matters (reached check); the ETA then needs the observed rate.
          (towards === 'down' ? -1 : 1) * FLAT_KG_PER_WEEK * 0.1;
    const eta = nutrition.projectGoalDate({
      fromDate: today,
      currentWeightKg: trendKg,
      targetWeightKg: targetKg,
      observedKgPerWeek: rateKgPerWeek,
      plannedKgPerWeek: planned,
    });
    const targetDate = goalInput?.targetDate ?? null;
    const delayDays = eta.date && targetDate ? time.diffDays(targetDate, eta.date) : null;
    const etaTone: Tone =
      eta.status === 'reached' ? 'good' : eta.status !== 'on_track' ? 'warn' : delayDays == null || delayDays <= ON_PLAN_DAYS ? 'good' : 'warn';
    goal = { targetKg, remainingKg: round1(Math.abs(trendKg - targetKg)), towards, eta, targetDate, delayDays, tone: etaTone };
  }

  const base = {
    today,
    count,
    recentCount,
    hasTrend,
    stale,
    first,
    last,
    days,
    trendKg,
    change7: change(7),
    change30: change(30),
    rateKgPerWeek,
    ratePctPerWeek,
    direction,
    tone,
    band,
    goal,
    plan: hasTrend ? planLine(trend, goalInput, first) : null,
    weeks: weekRows(daily, today),
  };
  return { ...base, insight: insightOf(base) };
}

// ---------------------------------------------------------------------------------------------
// Weigh-in sheet

/** |entry − trend| up to this is normal, up to `TYPO_WARN_KG` slightly off, above: "check again?". */
export const NORMAL_DIFF_KG = 1;
export const TYPO_WARN_KG = 1.5;

export type EntryCheck = { diffKg: number; level: 'same' | 'normal' | 'off' | 'typo' };

/** Compares a new reading with the trend (typo guard of the weigh-in sheet). */
export function checkEntry(valueKg: number, trendKg: number | null): EntryCheck | null {
  if (trendKg == null || !Number.isFinite(valueKg)) return null;
  const diffKg = round1(valueKg - trendKg);
  const ad = Math.abs(valueKg - trendKg);
  const level = ad < 0.05 ? 'same' : ad <= NORMAL_DIFF_KG ? 'normal' : ad <= TYPO_WARN_KG ? 'off' : 'typo';
  return { diffKg, level };
}

/** Trend after adding `valueKg` on `date` (what the saved state reports). */
export function trendAfter(weighIns: readonly health.WeighIn[], date: LocalDate, valueKg: number, today: LocalDate): number | null {
  const series = health.weightTrend([...weighIns, { date, weightKg: valueKg }], { until: today });
  return health.trendOn(series, today);
}

/** Parses a typed weight ("73,6" / "73.6"), rounded to 0.1 and kept inside min…max; null if not a number. */
export function parseWeightInput(text: string, min = 25, max = 350): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || text.trim() === '') return null;
  return Math.min(max, Math.max(min, round1(n)));
}
