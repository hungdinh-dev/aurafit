import { health, time } from '@aurafit/core';
import { useState } from 'react';

import { useWeighIns } from '@/features/health/api';
import { useWeightTrend } from '@/features/health/useWeightTrend';
import { WEIGHT_FETCH_DAYS } from '@/features/health/weightTrendView';
import { parseExplanation, useCurrentGoal, useCurrentTargets } from '@/features/nutrition/api';
import { isGoal, isSurveyComplete } from '@/features/onboarding/draft';
import { useSurvey } from '@/features/onboarding/hooks';
import { draftOf } from '@/features/onboarding/store';
import { useActiveRest, useHideNumbers } from '@/features/rest/api';
import { useGoalStarts, useIntakeMarks } from '@/features/week/api';
import { useFirstWeekSteps, usePlanWeek, useSurveyFocus, useThisWeek, useWeeklyMeeting } from '@/features/week/hooks';
import { useActiveProgram } from '@/features/workout/api';
import { useAuth } from '@/lib/auth';
import { useRetryFailed } from '@/lib/useRetryFailed';

import { useLatestTdeeReview, useTargetRowsAround } from './api';
import { lackBars, lacksData, windowCounts } from './calorieCards';
import { isAdaptive, usePlanScreen } from './hooks';
import { paceNote, saysWhatHelps, type PaceNote } from './pace';
import { useCalorieAnswer } from './useCalorieAnswer';
import { knownFocus, knownObstacle } from './weekText';
import { energySteps, goalLine, startWeightKg } from './whyNumbers';

export type WhereNote = { kind: 'first' } | { kind: 'resting' } | { kind: 'failed' } | { kind: 'pace'; pace: PaceNote; hasAdvice: boolean };

/**
 * Everything the Plan tab shows (PRG-07, board P6), read in one place: the page opens once all of it
 * has arrived, so nothing jumps. After that a part that could not be loaded says so in its own place.
 */
export function usePlanTab() {
  const { user } = useAuth();
  const survey = useSurvey();
  const goals = useGoalStarts();
  const { today, start, week } = usePlanWeek();
  const isFirstWeek = week?.firstWeek ?? false;

  const goal = useCurrentGoal();
  const hide = useHideNumbers();
  const rest = useActiveRest();
  const weighIns = useWeighIns(WEIGHT_FETCH_DAYS);
  const trend = useWeightTrend();
  const targets = useCurrentTargets();
  const targetRows = useTargetRowsAround();
  const review = useLatestTdeeReview(true);
  const plan = usePlanScreen('account');
  const program = useActiveProgram();
  const answers = useSurveyFocus();
  const meeting = useWeeklyMeeting();
  const thisWeek = useThisWeek();
  const firstSteps = useFirstWeekSteps(start ?? today, isFirstWeek);
  const marks = useIntakeMarks(time.addDays(today, -(health.REVIEW_WINDOW_DAYS - 1)), today);
  const answer = useCalorieAnswer();
  const retry = useRetryFailed();

  const parts = [goal, hide, rest, trend, targets, targetRows, review, program, answers, meeting, marks, isFirstWeek ? firstSteps : thisWeek];
  const isWaiting = goals.isLoading || (start !== null && (plan.loading || parts.some((q) => q.isLoading)));
  const visit = `${user?.id} ${start} ${today}`;
  const [opened, setOpened] = useState('');
  if (start && !isWaiting && opened !== visit) setOpened(visit);

  if (!user) {
    const hasDraft = survey.s.mode !== 'redo' && isSurveyComplete(survey.questions, draftOf(survey.s), survey.today);
    return { state: 'none', hasDraft } as const;
  }
  if (isWaiting && opened !== visit) return { state: 'loading' } as const;
  if (goals.data === undefined || (start !== null && goal.data === undefined)) {
    return { state: 'error', retry } as const;
  }
  const goalType = goal.data?.goal_type;
  if (!start || !week || !isGoal(goalType)) return { state: 'none', hasDraft: false } as const;

  const { view } = trend;
  const hideNumbers = hide.hideNumbers;
  const isResting = rest.period !== null;
  const targetKg = goalType === 'maintain' || goal.data?.target_weight_kg == null ? null : Number(goal.data.target_weight_kg);

  // The calorie target and the review of it
  const current = targets.data?.current ?? null;
  const explanation = parseExplanation(current?.explanation);
  const steps = current ? energySteps(current, explanation, plan.plan) : null;
  const counts = windowCounts({
    facts: thisWeek.recent,
    marks: marks.data ?? {},
    today,
    bmrKcal: explanation.bmrKcal ?? null,
    targetKcal: current?.kcal ?? null,
  });
  const offer = !isResting && plan.review.offer?.changed ? plan.review.offer : null;
  const isLacking =
    !isFirstWeek &&
    !isResting &&
    !offer &&
    !answer.answered &&
    review.data !== undefined &&
    marks.data !== undefined &&
    thisWeek.recent.length > 0 &&
    lacksData(plan.review.view, time.diffDays(start, today));
  const lack = isLacking ? { bars: lackBars(counts), kcal: current?.kcal ?? null } : null;

  // Where you are: the weigh-ins against the line of the plan
  const isWeightKnown = weighIns.data !== undefined && plan.isKnown;
  const pace = paceNote(view, goalType);
  const note: WhereNote = isFirstWeek
    ? { kind: 'first' }
    : isResting
      ? { kind: 'resting' }
      : isWeightKnown
        ? {
            kind: 'pace',
            // The card below counts the weigh-ins of its own rule: two numbers for one scale would confuse.
            pace: lack?.bars.some((b) => b.key === 'weighIns') ? { key: pace.key } : pace,
            hasAdvice: saysWhatHelps(pace.key, offer !== null || answer.answered?.decision === 'accepted'),
          }
        : { kind: 'failed' };

  return {
    state: 'ready',
    today,
    week,
    goal: goalType,
    hideNumbers,
    title: goalLine({
      goal: goalType,
      startKg: startWeightKg({ planFromKg: view.plan?.fromKg ?? null, start, weighIns: trend.weighIns }),
      targetKg,
      nowKg: view.trendKg ?? view.last?.weightKg ?? null,
      hideNumbers,
    }),
    where: {
      note,
      chart: !isFirstWeek && isWeightKnown && view.hasTrend && view.plan ? { plan: view.plan, days: view.days } : null,
      isRetrying: trend.isLoading || plan.loading,
      retry,
    },
    calories: {
      offer,
      observedKg: view.rateKgPerWeek,
      plannedKg: steps?.change?.kgPerWeek ?? plan.plan?.effectiveKgPerWeek ?? 0,
      isMeasured: current !== null && isAdaptive(current),
      isUnknown: !isFirstWeek && !isResting && (review.data === undefined || !plan.isKnown),
      isRetrying: review.isLoading || plan.loading,
      retry,
      lack,
      answer,
    },
    /** Null in the first week, which has its own steps. */
    tasks: isFirstWeek
      ? null
      : {
          ...thisWeek,
          retry,
          counts,
          isResting,
          focus: answers.focus,
          // The line sends to the weekly budget, which is all numbers.
          obstacle: hideNumbers && answers.obstacle === 'emotional' ? null : knownObstacle(answers.obstacle),
        },
    firstSteps: isFirstWeek ? { ...firstSteps, retry } : null,
    meeting: { isDue: meeting.due !== null, next: meeting.next },
    eat: {
      isKnown: targets.data !== undefined,
      current,
      isRetrying: targets.isLoading,
      retry,
    },
    why: {
      input: plan.input,
      plan: plan.plan,
      compare: plan.compare,
      // While resting the plan waits, so nothing is said about an open proposal.
      review: isResting && plan.review.view.kind === 'proposal' ? null : plan.review,
      steps,
      floorKcal: explanation.floorKcal ?? plan.plan?.result.explanation.floorKcal ?? null,
      isMeasured: current !== null && isAdaptive(current),
      targetKg,
    },
    edit: {
      targetKg,
      pace: plan.plan?.pace ?? null,
      /** Null without a training plan, undefined when it could not be loaded. */
      sessionsPerWeek: program.data === undefined ? undefined : (program.data?.daysPerWeek ?? null),
      focus: knownFocus(answers.focus[0]),
    },
  } as const;
}

export type PlanTab = ReturnType<typeof usePlanTab>;
export type ReadyPlan = Extract<PlanTab, { state: 'ready' }>;
