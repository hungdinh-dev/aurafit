import { nutrition } from '@aurafit/core';
import { useState } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { usePlannedTraining } from '@/features/energy/api';
import { useLatestWeightKg } from '@/features/health/cardio';
import { useCurrentGoal, useCurrentTargets, type NutritionTargetRow } from '@/features/nutrition/api';
import { choicesOf, isSurveyComplete, surveyPlanInput } from '@/features/onboarding/draft';
import { useSurvey } from '@/features/onboarding/hooks';
import { draftOf } from '@/features/onboarding/store';
import { useMyProfile } from '@/features/profile/api';

import { useLatestTdeeReview } from './api';
import { accountPlanInput, type AccountPlanSource, type PlanTraining } from './model';
import { reviewOffer, reviewView, type ReviewOffer, type ReviewView, type TargetInUse } from './tdeeReview';

/**
 * The row's TDEE was measured: an accepted proposal, a plan applied on top of one, or a change the
 * server still made by itself before 2026-12-29 (`weekly_adjust`).
 */
export function isAdaptive(row: { reason: string; explanation: unknown }): boolean {
  if (row.reason === 'weekly_adjust') return true;
  const e = row.explanation;
  return typeof e === 'object' && e !== null && (e as { tdeeSource?: unknown }).tdeeSource === 'provided';
}

function targetInUse(row: NutritionTargetRow | null): TargetInUse | null {
  return row?.tdee_kcal != null ? { tdeeKcal: row.tdee_kcal, measured: isAdaptive(row) } : null;
}

/**
 * The last weekly review (HLT-03) and the targets in use, for a page that only reports them. A
 * proposal is answered on `/plan` (`usePlanScreen`), nowhere else.
 */
export function useWeeklyReview() {
  const targets = useCurrentTargets();
  const latest = useLatestTdeeReview(true);
  const current = targets.data?.current ?? null;
  return {
    current,
    view: reviewView(latest.data ?? null, targetInUse(current), localToday()),
    loading: targets.isLoading || latest.isLoading,
    /** Never loaded. A refresh that fails keeps what was there. */
    failed: targets.isLoadingError || latest.isLoadingError,
    retry: () => void Promise.all([targets.refetch(), latest.refetch()]),
  };
}

export type PlanFrom = 'survey' | 'account';

/** Weekly review of the calorie target (HLT-03). `offer` = an open proposal the user can answer. */
export type PlanReview = { loading: boolean; view: ReviewView; offer: ReviewOffer | null };

export type PlanScreenData = {
  from: PlanFrom;
  loading: boolean;
  today: string;
  input: nutrition.PlanInput | null;
  plan: nutrition.PlanSummary | null;
  /** Planned training week behind the usual day ("Ngày vận động nhiều"). */
  training: PlanTraining;
  /** One summary per pace the page compares (gaining: no "Cấp tốc"; maintain: none). */
  compare: { pace: nutrition.ResolvedPace; plan: nutrition.PlanSummary }[];
  setPace: (pace: nutrition.ResolvedPace) => void;
  /** Survey: every question answered (the CTA saves the plan). */
  surveyComplete: boolean;
  /** Account: kcal of the targets in use, and whether this plan differs (pace changed or new rules). */
  storedKcal: number | null;
  canApply: boolean;
  /** Account: everything the plan is made of has arrived; else it is missing or would be another plan. */
  isKnown: boolean;
  /** Account only. */
  review: PlanReview;
};

/**
 * Data of the detailed plan page. `survey`: from the survey draft (the pace compare writes the pace
 * answer back). `account`: from the saved profile, latest weight, current goal and the TDEE in use
 * (measured once a proposal was accepted); another pace stays local until "Áp dụng kế hoạch này".
 */
export function usePlanScreen(from: PlanFrom): PlanScreenData {
  const survey = useSurvey();
  const today = from === 'survey' ? survey.today : localToday();
  const profile = useMyProfile();
  const weight = useLatestWeightKg();
  const goal = useCurrentGoal();
  const targets = useCurrentTargets();
  const planned = usePlannedTraining();
  const latestReview = useLatestTdeeReview(from === 'account');
  const [localPace, setLocalPace] = useState<nutrition.ResolvedPace | null>(null);

  let input: nutrition.PlanInput | null;
  let loading: boolean;
  let isKnown = true;
  let training: PlanTraining;
  const review: PlanReview = { loading: latestReview.isLoading || targets.isLoading, view: { kind: 'none' }, offer: null };
  if (from === 'survey') {
    const draft = draftOf(survey.s);
    input = surveyPlanInput(survey.questions, draft, today);
    loading = survey.loading;
    training = { program: null, survey: { kinds: choicesOf(draft, 'training'), days: draft.trainingDays } };
  } else {
    training = planned.data ?? { program: null, survey: null };
    const current = targets.data?.current ?? null;
    const source: AccountPlanSource = {
      profile: profile.data ?? null,
      weightKg: weight.data ?? null,
      goal: goal.data ?? null,
      targets: current ? { tdee_kcal: current.tdee_kcal, kcal: current.kcal, adaptive: isAdaptive(current) } : null,
    };
    input = accountPlanInput(source, today, localPace ?? undefined);
    review.view = reviewView(latestReview.data ?? null, targetInUse(current), today);
    // A proposal keeps the saved pace, whatever pace the page is comparing.
    const saved = accountPlanInput(source, today);
    if (review.view.kind === 'proposal' && current && saved) review.offer = reviewOffer(review.view.proposal, saved, current.kcal);
    const parts = [profile, weight, goal, targets];
    loading = parts.some((q) => q.isLoading);
    isKnown = parts.every((q) => q.data !== undefined);
  }

  const plan = input ? nutrition.planSummary(input) : null;
  const compare =
    input && plan && plan.goal !== 'maintain'
      ? nutrition.PLAN_PACES.filter((p) => p !== 'hard' || plan.losing).map((p) => ({
          pace: p,
          plan: nutrition.planSummary({ ...input, pace: p }),
        }))
      : [];

  const storedKcal = from === 'account' ? (targets.data?.current?.kcal ?? null) : null;
  const paceChanged = from === 'account' && localPace != null && localPace !== goal.data?.pace;
  return {
    from,
    loading,
    today,
    input,
    plan,
    training,
    compare,
    setPace: (pace) => {
      if (from === 'survey') survey.s.setChoice('pace', pace);
      else setLocalPace(pace);
    },
    surveyComplete: from === 'survey' && isSurveyComplete(survey.questions, draftOf(survey.s), today),
    storedKcal,
    canApply: from === 'account' && plan != null && (paceChanged || storedKcal !== plan.kcal),
    isKnown,
    review,
  };
}
