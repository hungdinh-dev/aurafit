import { nutrition } from '@aurafit/core';
import { useState } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { usePlannedTraining } from '@/features/energy/api';
import { useLatestWeightKg } from '@/features/health/cardio';
import { useCurrentGoal, useCurrentTargets } from '@/features/nutrition/api';
import { choicesOf, isSurveyComplete, surveyPlanInput } from '@/features/onboarding/draft';
import { useSurvey } from '@/features/onboarding/hooks';
import { draftOf } from '@/features/onboarding/store';
import { useMyProfile } from '@/features/profile/api';

import { accountPlanInput, type PlanTraining } from './model';

/** The row's TDEE was measured: a weekly check-in, or a plan applied on top of one. */
function isAdaptive(row: { reason: string; explanation: unknown }): boolean {
  if (row.reason === 'weekly_adjust') return true;
  const e = row.explanation;
  return typeof e === 'object' && e !== null && (e as { tdeeSource?: unknown }).tdeeSource === 'provided';
}

export type PlanFrom = 'survey' | 'account';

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
};

/**
 * Data of the detailed plan page. `survey`: from the survey draft (the pace compare writes the pace
 * answer back). `account`: from the saved profile, latest weight, current goal and the TDEE in use
 * (adaptive after check-ins); another pace stays local until "Áp dụng kế hoạch này".
 */
export function usePlanScreen(from: PlanFrom): PlanScreenData {
  const survey = useSurvey();
  const today = from === 'survey' ? survey.today : localToday();
  const profile = useMyProfile();
  const weight = useLatestWeightKg();
  const goal = useCurrentGoal();
  const targets = useCurrentTargets();
  const planned = usePlannedTraining();
  const [localPace, setLocalPace] = useState<nutrition.ResolvedPace | null>(null);

  let input: nutrition.PlanInput | null;
  let loading: boolean;
  let training: PlanTraining;
  if (from === 'survey') {
    const draft = draftOf(survey.s);
    input = surveyPlanInput(survey.questions, draft, today);
    loading = survey.loading;
    training = { program: null, survey: { kinds: choicesOf(draft, 'training'), days: draft.trainingDays } };
  } else {
    training = planned.data ?? { program: null, survey: null };
    const current = targets.data?.current ?? null;
    input = accountPlanInput(
      {
        profile: profile.data ?? null,
        weightKg: weight.data ?? null,
        goal: goal.data ?? null,
        targets: current ? { tdee_kcal: current.tdee_kcal, kcal: current.kcal, adaptive: isAdaptive(current) } : null,
      },
      today,
      localPace ?? undefined,
    );
    loading = profile.isLoading || weight.isLoading || goal.isLoading || targets.isLoading;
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
  };
}
