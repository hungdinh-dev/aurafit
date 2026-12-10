/**
 * Provisional score of a day (COA-01) – the single place that gathers the score inputs, used by
 * the Today screen and by the "how is today's score calculated" screen so both show the same
 * number. Display-only: the real score is written by close-day at 03:00 the next morning.
 */
import { coach, health, time } from '@aurafit/core';
import { useMemo } from 'react';

import { useDailySummaries, useSleepFor, useWaterToday, useWeighIns } from '@/features/health/api';
import { useFreeDays } from '@/features/nutrition/api';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useMyProfile } from '@/features/profile/api';
import { useTaskDefinitions, useTaskLogs } from '@/features/tasks/api';
import { taskProgress, tasksForWeekday } from '@/features/tasks/logic';

import { useCoachSettings, useCoachState } from './api';
import { asStrictness, provisionalScore, resolveFreeDayFor, sleepTargetFor, weighInDueOn, type ProvisionalScore } from './insights';
import type { ScoreFacts } from './scoreBreakdown';
import { useTodayPlan, type TodayPlan } from './useTodayPlan';

export interface TodayScore {
  day: string;
  strictness: coach.Strictness;
  provisional: ProvisionalScore;
  facts: ScoreFacts;
  freeDay: coach.FreeDayResolution;
  shields: number;
  waterTargetMl: number | null;
  sleepTargetMin: number;
  tasks: { done: number; total: number };
  plan: TodayPlan;
  /** Underlying queries, for screens that also show / refresh them. */
  nutrition: ReturnType<typeof useDayNutrition>;
  water: ReturnType<typeof useWaterToday>;
  sleep: ReturnType<typeof useSleepFor>;
  isLoading: boolean;
}

export function useTodayScore(day: string): TodayScore {
  const profile = useMyProfile();
  const settings = useCoachSettings();
  const state = useCoachState();
  const nutrition = useDayNutrition(day);
  const water = useWaterToday(day);
  const sleep = useSleepFor(day);
  const weighIns = useWeighIns(30);
  const recent = useDailySummaries(time.addDays(day, -2), time.addDays(day, -1));
  const taskDefs = useTaskDefinitions();
  const taskLogs = useTaskLogs(day);
  const freeDays = useFreeDays(time.startOfWeek(day), day);
  const plan = useTodayPlan(day);

  const strictness = asStrictness(settings.data?.strictness);
  const shields = state.data?.shields ?? 0;
  const allowance = coach.freeDayAllowance(strictness, settings.data?.free_days_per_week);
  const freeDay = useMemo(
    () => resolveFreeDayFor({ day, rows: freeDays.data ?? [], allowance, shieldsAvailable: shields }),
    [day, freeDays.data, allowance, shields],
  );

  const weights = weighIns.data ?? [];
  const latestWeight = weights.filter((w) => w.date <= day).at(-1)?.weightKg ?? null;
  const isTrainingDay = plan.training.scheduled > 0 || plan.training.completed > 0;
  const waterTargetMl = latestWeight ? health.waterTargetMl({ weightKg: latestWeight, isTrainingDay }) : null;
  const waterMl = water.data ?? 0;

  const sleepTargetMin = sleepTargetFor(profile.data?.birth_date, day);
  const sleepMin = sleep.data?.durationMin ?? null;

  const scheduledTasks = tasksForWeekday(taskDefs.data ?? [], time.isoWeekday(day));
  const tasks = taskProgress(scheduledTasks, taskLogs.data ?? []);
  const weighInDue = weighInDueOn(day, recent.data ?? []);
  const weighed = weights.some((w) => w.date === day);

  const targets = nutrition.targets;
  const consumed = nutrition.consumed;
  const provisional = useMemo(
    () =>
      provisionalScore({
        strictness,
        isFreeDay: false,
        freeDay: freeDay.kind,
        nutrition: targets
          ? {
              mealsLogged: nutrition.mealsLogged,
              kcalIn: consumed.kcal,
              kcalTarget: targets.kcal,
              kcalFloor: nutrition.floorKcal,
              proteinG: consumed.protein_g,
              proteinTargetG: targets.protein_g,
              sugarG: consumed.sugar_g,
              sugarLimitG: targets.sugar_g,
            }
          : null,
        sleepMin,
        sleepTargetMin,
        waterMl,
        waterTargetMl,
        tasks: { scheduled: tasks.total, completed: tasks.done },
        workout: plan.training,
        weight: { weighInDue, weighed },
      }),
    [
      strictness,
      freeDay.kind,
      targets,
      nutrition.mealsLogged,
      nutrition.floorKcal,
      consumed,
      sleepMin,
      sleepTargetMin,
      waterMl,
      waterTargetMl,
      tasks.total,
      tasks.done,
      plan.training,
      weighInDue,
      weighed,
    ],
  );

  const facts: ScoreFacts = {
    mealsLogged: nutrition.mealsLogged,
    kcalIn: consumed.kcal,
    kcalTarget: targets?.kcal ?? null,
    kcalFloor: nutrition.floorKcal,
    proteinG: consumed.protein_g,
    proteinTargetG: targets?.protein_g ?? null,
    sugarG: consumed.sugar_g,
    sugarLimitG: targets?.sugar_g ?? null,
    sleepMin,
    sleepTargetMin,
    waterMl,
    waterTargetMl,
  };

  return {
    day,
    strictness,
    provisional,
    facts,
    freeDay,
    shields,
    waterTargetMl,
    sleepTargetMin,
    tasks: { done: tasks.done, total: tasks.total },
    plan,
    nutrition,
    water,
    sleep,
    isLoading: nutrition.isLoading || settings.isLoading || plan.isLoading,
  };
}
