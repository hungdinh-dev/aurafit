/** What the weekly meeting reads: the week, the meals per day and the calorie proposal. */
import { time, type nutrition } from '@aurafit/core';
import { useEffect, useState } from 'react';

import { useWeightTrend } from '@/features/health/useWeightTrend';
import { parseExplanation, useCurrentTargets } from '@/features/nutrition/api';
import { offerWhy, type OfferWhy } from '@/features/plan/calorieCards';
import { usePlanScreen } from '@/features/plan/hooks';
import { paceNote } from '@/features/plan/pace';
import type { ReviewOffer } from '@/features/plan/tdeeReview';
import { useCalorieAnswer } from '@/features/plan/useCalorieAnswer';
import { energySteps } from '@/features/plan/whyNumbers';
import { useActiveRest } from '@/features/rest/api';
import { usePlanWeek, useWeekFacts } from '@/features/week/hooks';
import { useMeetingData } from '@/features/week/useMeetingData';

import { calorieState, type CalorieState } from './model';

/** The week of Monday `weekStart`; `late`: its Sunday is over, so the week being planned has begun. */
export function useReviewedWeek(weekStart: string) {
  const data = useMeetingData(weekStart);
  return { ...data, late: data.today > data.weekEnd };
}

export type ReviewedWeek = ReturnType<typeof useReviewedWeek>;

/** The days `useMeetingData` reads: the same range, so nothing is fetched twice. */
const FACT_DAYS = 8 * 7;

/** Date → how many of the four meals have food. */
export function useMealCounts(weekEnd: string, today: string): ReadonlyMap<string, number> {
  const { facts } = useWeekFacts(time.addDays(weekEnd, -(FACT_DAYS - 1)), time.minDate(weekEnd, today));
  return new Map(facts.map((f) => [f.date, f.slots.length]));
}

/** The server measures the week now; longer than this nobody waits for it. */
const REVIEW_WAIT_MS = 8000;

type View = {
  state: CalorieState;
  offer: ReviewOffer | null;
  /** What the scale shows; null when only the measured burn explains the proposal. */
  why: OfferWhy | null;
  answered: ReturnType<typeof useCalorieAnswer>['answered'];
};

/** Why the proposal comes: from the same numbers as on the Plan tab (`usePlanTab`), so both pages say the same. */
function useOfferReason(offer: ReviewOffer | null, plan: nutrition.PlanSummary | null): { why: View['why']; isLoading: boolean } {
  const { view, isLoading } = useWeightTrend();
  const { week } = usePlanWeek();
  const current = useCurrentTargets().data?.current ?? null;
  if (!offer) return { why: null, isLoading };
  const steps = current ? energySteps(current, parseExplanation(current.explanation), plan) : null;
  const why = offerWhy({
    direction: offer.proposal.direction,
    goal: offer.plan.goal,
    observedKg: view.rateKgPerWeek,
    plannedKg: steps?.change?.kgPerWeek ?? plan?.effectiveKgPerWeek ?? 0,
    // The first week gets no verdict yet.
    pace: week?.firstWeek ? null : paceNote(view, offer.plan.goal).key,
  });
  return { why, isLoading };
}

/**
 * The calorie proposal of step 4. `reviewing`: the server is asked for this week's review; `shown`:
 * the card is on screen. A proposal that comes too late does not push its way in any more: it is there
 * when the page is opened again, and on the Plan tab.
 */
export function useCalorieCard({ reviewing, shown }: { reviewing: boolean; shown: boolean }) {
  const plan = usePlanScreen('account');
  const answer = useCalorieAnswer();
  const rest = useActiveRest();
  const [gaveUp, setGaveUp] = useState(false);
  const [held, setHeld] = useState<View | null>(null);

  // While resting the plan waits (COA-09): no proposal, here as on the Plan tab.
  const resting = rest.period !== null;
  const offer = !resting && plan.review.offer?.changed ? plan.review.offer : null;
  const reason = useOfferReason(offer, plan.plan);
  const waiting = !resting && (reviewing || plan.loading || plan.review.loading || rest.isLoading || reason.isLoading);
  if (!shown && gaveUp) setGaveUp(false);
  useEffect(() => {
    if (!shown || !waiting) return;
    const id = setTimeout(() => setGaveUp(true), REVIEW_WAIT_MS);
    return () => clearTimeout(id);
  }, [shown, waiting]);

  const { answered } = answer;
  const state = calorieState({ waiting, gaveUp, hasAnswer: answered !== null, hasOffer: offer !== null });
  const now: View = { state, offer, why: reason.why, answered };
  // What is being answered stays on screen while the numbers under it change.
  const view = held ?? now;
  const run = async (work: () => Promise<boolean>) => {
    setHeld(view);
    await work();
    setHeld(null);
  };

  const actions = {
    accept: () => {
      if (offer) void run(() => answer.accept(offer));
    },
    keep: () => {
      if (offer) void run(() => answer.keep(offer));
    },
    undo: () => {
      // The question comes back because the user wants it, not because the server was slow.
      setGaveUp(false);
      void run(answer.undo);
    },
  };
  return {
    ...view,
    ...actions,
    busy: answer.busy,
    /** Tries the step that failed again. */
    retry: answer.failed ? actions[answer.failed] : null,
  };
}

export type CalorieCardData = ReturnType<typeof useCalorieCard>;
