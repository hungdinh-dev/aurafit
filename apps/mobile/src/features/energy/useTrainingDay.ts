import { workout, type time } from '@aurafit/core';

import { useTodayPlan } from '@/features/coach/useTodayPlan';

import { usePlannedTraining } from './api';

/**
 * Is `day` a weights day? The one answer (core `isTrainingDay`, shared with close-day) for Today,
 * Train, the movement and water targets and the activity-kcal page, so no screen calls a day a rest
 * day that another one trains.
 */
export function useTrainingDay(day: time.LocalDate): { trainingDay: boolean; isLoading: boolean } {
  const plan = useTodayPlan(day);
  const planned = usePlannedTraining();
  return {
    trainingDay: workout.isTrainingDay({
      day,
      trained: plan.training.completed > 0,
      // A program that starts later has nothing on the calendar yet.
      program: plan.hasProgram ? { planned: plan.started && plan.planned !== null } : null,
      survey: planned.data?.survey ?? null,
    }),
    isLoading: plan.isLoading || planned.isLoading,
  };
}
