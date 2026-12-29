/**
 * The pace in one short sentence for the Plan tab (PRG-07). It rephrases what `/progress/weight`
 * concludes (`weightView().insight`), so the two screens never disagree; without a deadline that page
 * only gives a date, and the plan line decides here. No kg in it: the text also works while numbers
 * are hidden. Pure – tested in `__tests__/pace.test.ts`.
 */
import { health, time, type nutrition } from '@aurafit/core';

import { MIN_TREND_WEIGH_INS, ON_PLAN_DAYS, planKgOn, type PlanLine, type WeightView } from '@/features/health/weightTrendView';

export const PACE_KEYS = [
  'few', 'early',
  'onPlan', 'onPlanBelow', 'onPlanAbove', 'behind', 'behindGain', 'ahead', 'aheadGain', 'tooFast',
  'flat', 'flatRecomp', 'flatGain', 'upWeek', 'upStreak', 'awayDown', 'reached', 'steady',
  'keepFlat', 'keepUp', 'keepDown',
] as const;
export type PaceKey = (typeof PACE_KEYS)[number];

export interface PaceNote {
  key: PaceKey;
  /** `few`: mornings still to weigh in; left out where another card already counts them. */
  count?: number;
}

export type PaceView = Pick<
  WeightView,
  'today' | 'recentCount' | 'stale' | 'days' | 'direction' | 'trendKg' | 'rateKgPerWeek' | 'band' | 'goal' | 'plan' | 'insight'
>;

/** Nearer to the plan line than this is "on it", and less than that is never "off plan" (our own rules). */
const NEAR_PLAN_KG = 0.2;
const MIN_OFF_PLAN_KG = 0.3;
/** Losing over 1 % a week is only a warning when it is this much faster than the plan itself (our own rule). */
const FASTER_THAN_PLAN = 1.2;

export function paceNote(view: PaceView, goal: nutrition.GoalType): PaceNote {
  const { insight, direction } = view;
  if (insight.key === 'few' || view.stale) return { key: 'few', count: Math.max(1, MIN_TREND_WEIGH_INS - view.recentCount) };
  // Enough mornings, but the first one is less than a week ago: no rate yet.
  if (insight.key === 'stale') return { key: 'early' };

  if (goal === 'maintain') return { key: direction === 'up' ? 'keepUp' : direction === 'down' ? 'keepDown' : 'keepFlat' };
  const gaining = goal === 'gain_muscle';
  // Without a target weight the trend assumes losing; the goal knows better which way is right.
  if (gaining && !view.goal) return { key: direction === 'up' ? 'steady' : direction === 'down' ? 'awayDown' : 'flatGain' };

  switch (insight.key) {
    case 'reached':
    case 'upWeek':
    case 'upStreak':
    case 'awayDown':
      return { key: insight.key };
    case 'flat':
      return { key: gaining ? 'flatGain' : goal === 'recomp' ? 'flatRecomp' : 'flat' };
  }

  if (tooFast(view)) return { key: 'tooFast' };
  const gap = gapToPlan(view);
  const verdict = insight.key === 'behind' || insight.key === 'ahead' ? insight.key : verdictOf(view, gap, gaining);
  if (verdict === 'behind') return { key: gaining ? 'behindGain' : 'behind' };
  if (verdict === 'ahead') return { key: gaining ? 'aheadGain' : 'ahead' };
  if (gap === null) return { key: insight.key === 'onPlan' || insight.key === 'onPlanLate' ? 'onPlan' : 'steady' };
  return { key: gap <= -NEAR_PLAN_KG ? 'onPlanBelow' : gap >= NEAR_PLAN_KG ? 'onPlanAbove' : 'onPlan' };
}

/** Sentences that end with "wait" or "eat as you do now". */
const WAITS: readonly PaceKey[] = [
  'behind', 'behindGain', 'flat', 'flatGain', 'upWeek', 'upStreak', 'awayDown', 'steady', 'keepUp', 'keepDown',
];

/** Whether the sentence goes on with what helps: not while a change of the target is proposed right below it. */
export const saysWhatHelps = (key: PaceKey, isTargetChanging: boolean): boolean => !(isTargetChanging && WAITS.includes(key));

/** Kg a week of the plan line, unsigned. */
const plannedWeekKg = ({ fromKg, toKg, from, to }: PlanLine): number => (Math.abs(toKg - fromKg) / time.diffDays(from, to)) * 7;

function tooFast({ direction, band, plan, rateKgPerWeek }: PaceView): boolean {
  if (direction !== 'down' || band?.tone !== 'warn' || rateKgPerWeek === null) return false;
  return !plan || Math.abs(rateKgPerWeek) > plannedWeekKg(plan) * FASTER_THAN_PLAN;
}

/** Without a deadline: about a week away from the line is off plan (the week of `ON_PLAN_DAYS` on the weight page). */
function verdictOf({ insight, plan }: PaceView, gap: number | null, gaining: boolean): 'behind' | 'ahead' | null {
  if (insight.key === 'onPlan' || insight.key === 'onPlanLate' || !plan || gap === null) return null;
  const limit = Math.max(MIN_OFF_PLAN_KG, (plannedWeekKg(plan) / 7) * ON_PLAN_DAYS);
  if (Math.abs(gap) < limit) return null;
  return gap > 0 === gaining ? 'ahead' : 'behind';
}

/**
 * Kg above (+) or below (−) the plan line today. The trend runs about 9 days behind the scale: against
 * the bare line even somebody exactly on plan looks late. So it is also compared with the plan smoothed
 * the same way (same days, same `health.weightTrend`), and only what both agree on counts.
 */
function gapToPlan({ plan, days, today, trendKg }: PaceView): number | null {
  const line = planKgOn(plan, today);
  if (!plan || line === null || trendKg === null) return null;
  const asPlanned = days.flatMap((d) => {
    const kg = d.weightKg === null || d.date === plan.from ? null : planKgOn(plan, d.date);
    return kg === null ? [] : [{ date: d.date, weightKg: kg }];
  });
  const smoothed = health.trendOn(health.weightTrend([{ date: plan.from, weightKg: plan.fromKg }, ...asPlanned], { until: today }), today);
  const seen = Math.round((trendKg - line) * 100) / 100;
  const real = Math.round((trendKg - (smoothed ?? line)) * 100) / 100;
  if (Math.sign(seen) !== Math.sign(real)) return 0;
  return Math.abs(seen) < Math.abs(real) ? seen : real;
}
