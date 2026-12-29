/**
 * Provisional score of a day (COA-01) – the single place that gathers the score inputs, used by
 * the Today screen and by the "how is today's score calculated" screen so both show the same
 * number. Display-only: the real score is written by close-day at 03:00 the next morning.
 */
import { coach, health, time } from '@aurafit/core';

import { useTrainingDay } from '@/features/energy/useTrainingDay';
import { useDailySummaries, useSleepFor, useWaterToday, useWeighIns } from '@/features/health/api';
import { useFreeDays } from '@/features/nutrition/api';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useMyProfile } from '@/features/profile/api';
import { useTaskDefinitions, useTaskLogs } from '@/features/tasks/api';
import { taskProgress, tasksForWeekday } from '@/features/tasks/logic';
import { deviceTimeZone } from '@/lib/locale';

import { useCoachSettings, useCoachState } from './api';
import { asStrictness, provisionalScore, resolveFreeDayFor, sleepTargetFor, type ProvisionalScore } from './insights';
import { useTodayPlan, type TodayPlan } from './useTodayPlan';

/** Days looked back for the usual wake-up time and for the last weigh-in (same windows as close-day). */
const WAKE_WINDOW_DAYS = 14;
const WEIGH_IN_DAYS = 180;

export interface TodayScore {
  day: string;
  strictness: coach.Strictness;
  provisional: ProvisionalScore;
  facts: coach.DayFacts;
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
  /** First load of anything the score needs: a part still loading would read as "not logged". */
  isLoading: boolean;
}

export function useTodayScore(day: string): TodayScore {
  const profile = useMyProfile();
  const settings = useCoachSettings();
  const state = useCoachState();
  const nutrition = useDayNutrition(day);
  const water = useWaterToday(day);
  const sleep = useSleepFor(day);
  const weighIns = useWeighIns(WEIGH_IN_DAYS);
  const recent = useDailySummaries(time.addDays(day, -WAKE_WINDOW_DAYS), time.addDays(day, -1));
  const taskDefs = useTaskDefinitions();
  const taskLogs = useTaskLogs(day);
  const freeDays = useFreeDays(time.startOfWeek(day), day);
  const plan = useTodayPlan(day);
  const training = useTrainingDay(day);

  const strictness = asStrictness(settings.data?.strictness);
  const shields = state.data?.shields ?? 0;
  const allowance = coach.freeDayAllowance(strictness, settings.data?.free_days_per_week);
  const freeDay = resolveFreeDayFor({ day, rows: freeDays.data ?? [], allowance, shieldsAvailable: shields });

  const weights = weighIns.data ?? [];
  const latestWeight = weights.filter((w) => w.date <= day).at(-1)?.weightKg ?? null;
  const waterTargetMl = latestWeight
    ? health.waterTargetMl({ weightKg: latestWeight, isTrainingDay: training.trainingDay })
    : null;
  const sleepTargetMin = sleepTargetFor(profile.data?.birth_date, day);

  const scheduledTasks = tasksForWeekday(taskDefs.data ?? [], time.isoWeekday(day));
  const tasks = taskProgress(scheduledTasks, taskLogs.data ?? []);

  const closedDays = recent.data ?? [];
  const closedWeight = (date: string) =>
    closedDays.some((s) => s.local_date === date) ? { weightKg: weights.find((w) => w.date === date)?.weightKg ?? null } : null;
  const wakeTimes = [...closedDays].reverse().flatMap((s) => (s.wake_time ? [time.parseTimeOfDay(s.wake_time)] : []));
  const zone = deviceTimeZone();
  const minuteOf = (iso: string | null | undefined) => (iso ? time.localMinutesOfDay(new Date(iso), zone) : null);

  const { targets, consumed } = nutrition;
  const facts: coach.DayFacts = {
    mealsLogged: (nutrition.meals ?? []).filter((m) => m.meal_items.length > 0).length,
    kcalIn: consumed.kcal,
    proteinG: consumed.protein_g,
    sugarG: consumed.sugar_g,
    target: targets ? { kcal: targets.kcal, proteinG: targets.protein_g, sugarG: targets.sugar_g } : null,
    kcalFloor: nutrition.floorKcal,
    sleepMin: sleep.data?.durationMin ?? null,
    sleepTargetMin,
    wakeTimeMin: minuteOf(sleep.data?.wakeAt),
    usualWakeMin: coach.usualWakeMin(wakeTimes),
    bedtimeMin: minuteOf(sleep.data?.bedAt),
    waterMl: water.data ?? 0,
    waterTargetMl,
    workouts: plan.training,
    tasks: { scheduled: tasks.total, completed: tasks.done },
    weighInDue: coach.isWeighInDue([closedWeight(time.addDays(day, -1)), closedWeight(time.addDays(day, -2))]),
    weighed: weights.some((w) => w.date === day),
  };

  return {
    day,
    strictness,
    provisional: provisionalScore({ strictness, freeDay: freeDay.kind, facts }),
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
    isLoading:
      profile.isLoading ||
      settings.isLoading ||
      nutrition.isLoading ||
      freeDays.isLoading ||
      plan.isLoading ||
      training.isLoading ||
      water.isLoading ||
      sleep.isLoading ||
      weighIns.isLoading ||
      recent.isLoading ||
      taskDefs.isLoading ||
      taskLogs.isLoading,
  };
}
