/**
 * What the calorie cards of the Plan tab say (HLT-03, board P6): how sure a proposal is and why it
 * comes, or what is still missing before the app can judge the target. Pure – tested in
 * `__tests__/calorieCards.test.ts`.
 */
import { coach, health, time, type nutrition } from '@aurafit/core';

import { FLAT_KG_PER_WEEK } from '@/features/health/weightTrendView';

import type { PaceKey } from './pace';
import type { ReviewProposal, ReviewView } from './tdeeReview';

// The proposal --------------------------------------------------------------------------------

/** "Fairly sure" up to this standard deviation, about 5 % of a usual day (our own rule). */
const SURE_MARGIN_KCAL = 100;

export function sureness(marginKcal: number | null): 'sure' | 'fair' {
  return marginKcal !== null && marginKcal <= SURE_MARGIN_KCAL ? 'sure' : 'fair';
}

export type OfferWhy =
  | { key: 'loseFaster' | 'loseSlower' | 'gainFaster' | 'gainSlower'; rateKg: number; planKg: number }
  | { key: 'keepUp' | 'keepDown'; rateKg: number };

/** What the sentence at the top of the page may say next to each reason: "on pace" and "slower than planned" would not go together. */
const PACES_FOR: Readonly<Record<OfferWhy['key'], readonly PaceKey[]>> = {
  loseFaster: ['ahead', 'tooFast', 'onPlanBelow'],
  loseSlower: ['behind', 'onPlanAbove'],
  gainFaster: ['aheadGain', 'onPlanAbove'],
  gainSlower: ['behindGain', 'onPlanBelow'],
  keepUp: ['keepUp'],
  keepDown: ['keepDown'],
};

/**
 * The reason on the scale, when the weight really moves the way the proposal says; null otherwise:
 * then only the measured burn explains it (`reviewWhyText`). `plannedKg` is unsigned.
 */
export function offerWhy(input: {
  direction: ReviewProposal['direction'];
  goal: nutrition.GoalType;
  /** Signed kg per week of the weight trend. */
  observedKg: number | null;
  plannedKg: number;
  /** `paceNote` of today; null when the page gives no verdict. */
  pace: PaceKey | null;
}): OfferWhy | null {
  const why = scaleReason(input);
  return why && input.pace && PACES_FOR[why.key].includes(input.pace) ? why : null;
}

function scaleReason({ direction, goal, observedKg, plannedKg }: Omit<Parameters<typeof offerWhy>[0], 'pace'>): OfferWhy | null {
  if (observedKg === null) return null;
  const more = direction === 'higher';
  const rateKg = Math.abs(observedKg);
  if (rateKg < FLAT_KG_PER_WEEK) return null;
  const falling = observedKg < 0;
  if (goal === 'maintain') return falling === more ? { key: falling ? 'keepDown' : 'keepUp', rateKg } : null;

  const gaining = goal === 'gain_muscle';
  if (falling === gaining || Math.abs(rateKg - plannedKg) < FLAT_KG_PER_WEEK) return null;
  const faster = rateKg > plannedKg;
  // Eating more slows a loss down and speeds a gain up.
  if (gaining ? faster === more : faster !== more) return null;
  const key = gaining ? (more ? 'gainSlower' : 'gainFaster') : more ? 'loseFaster' : 'loseSlower';
  return { key, rateKg, planKg: plannedKg };
}

// Not enough data -------------------------------------------------------------------------------

/** Before that nobody expects a verdict (our own rule). */
const MIN_PLAN_DAYS = 7;

/** The app could not judge the target yet: the last review says so, or none ran although the plan is a week old. */
export function lacksData(view: ReviewView, planDays: number): boolean {
  if (view.kind === 'none') return planDays >= MIN_PLAN_DAYS;
  return view.kind === 'note' && view.note.key === 'not_enough_data';
}

export interface LackBar {
  key: 'weighIns' | 'loggedDays';
  have: number;
  need: number;
}

export interface WindowInput {
  /** At least the last `health.REVIEW_WINDOW_DAYS` days. */
  facts: readonly Pick<coach.WeekFact, 'date' | 'kcal' | 'weightKg'>[];
  marks: Readonly<Record<string, coach.IntakeMark>>;
  today: string;
  bmrKcal: number | null;
  targetKcal: number | null;
}

/** Weigh-ins and fully logged days of the last two weeks, today included. */
export function windowCounts({ facts, marks, today, bmrKcal, targetKcal }: WindowInput): { weighIns: number; loggedDays: number } {
  const from = time.addDays(today, -(health.REVIEW_WINDOW_DAYS - 1));
  const recent = facts.filter((f) => f.date >= from && f.date <= today);
  const days = coach.weekDayStates(
    recent.map(({ date, kcal }) => ({ date, kcal, mark: marks[date] ?? null })),
    { today, bmrKcal, targetKcal },
  );
  return {
    weighIns: recent.filter((f) => f.weightKg !== null).length,
    loggedDays: days.filter((d) => d.state === 'logged' || d.state === 'confirmed').length,
  };
}

/** What the next review still misses; nothing for what is already enough. */
export function lackBars({ weighIns, loggedDays }: ReturnType<typeof windowCounts>): LackBar[] {
  const bars: LackBar[] = [
    { key: 'weighIns', have: weighIns, need: health.MIN_WEIGH_INS },
    { key: 'loggedDays', have: loggedDays, need: health.MIN_LOGGED_DAYS },
  ];
  return bars.filter((b) => b.have < b.need);
}
