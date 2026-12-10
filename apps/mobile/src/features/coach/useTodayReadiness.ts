/**
 * Today's training readiness (WRK-06) – one hook for the Today card, the Train tab and the
 * readiness explanation, so all three show the same number. Inputs: last night's sleep (log),
 * yesterday's closed summary (kcal, protein), 3-day training load and the recovery of the muscles
 * of today's session; core `computeReadiness` does the scoring.
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useDailySummaries, useSleepFor } from '@/features/health/api';
import { useCurrentTargets } from '@/features/nutrition/api';
import { useMyProfile } from '@/features/profile/api';
import { useRecovery } from '@/features/recovery/useRecovery';
import { useTrainingSets } from '@/features/workout/api';
import { plannedRecoveryPct, trainingLoad } from '@/features/workout/plan';

import { sleepTargetFor } from './insights';
import { buildReadinessInput } from './readiness';
import { useTodayPlan, type TodayPlan } from './useTodayPlan';

export interface PlannedMuscle {
  code: workout.MuscleCode;
  recoveryPct: number;
}

export interface TodayReadiness {
  result: workout.ReadinessResult;
  input: workout.ReadinessInput;
  plan: TodayPlan;
  /** Primary muscles of the session readiness looked at, least recovered first. */
  muscles: PlannedMuscle[];
  isLoading: boolean;
}

/**
 * @param exercises today's exercises when the caller already has them (Train tab: adapted to the
 *   picked equipment); defaults to the same session `useTodayPlan` derives.
 */
export function useTodayReadiness(day: string, exercises?: readonly workout.PlannedExercise[]): TodayReadiness {
  const profile = useMyProfile();
  const sleep = useSleepFor(day);
  const yesterday = useDailySummaries(time.addDays(day, -1), time.addDays(day, -1));
  const targets = useCurrentTargets();
  const training = useTrainingSets(14);
  const recovery = useRecovery();
  const plan = useTodayPlan(day);
  const list = exercises ?? plan.exercises;

  const sleepTargetMin = sleepTargetFor(profile.data?.birth_date, day);
  const ySum = yesterday.data?.[0] ?? null;
  const proteinTargetG = targets.data?.current?.protein_g ?? null;

  return useMemo(() => {
    const load = trainingLoad(training.sets, Date.parse(recovery.nowIso));
    const codes = [...new Set(list.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))];
    const muscles = codes
      .map((code) => ({ code, recoveryPct: Math.round(recovery.muscles[code].recoveryPct) }))
      .sort((a, b) => a.recoveryPct - b.recoveryPct);
    const input = buildReadinessInput({
      sleepMin: sleep.data?.durationMin ?? null,
      sleepTargetMin,
      sleepQuality: sleep.data?.quality ?? null,
      kcalYesterday: ySum?.kcal_in ?? null,
      kcalTargetYesterday: ySum?.kcal_target ?? null,
      proteinYesterdayG: ySum?.protein_g ?? null,
      proteinTargetG,
      load,
      // No resting-HR baseline is stored yet, so this factor is not counted (see the explanation).
      restingHr: ySum?.resting_hr ?? null,
      restingHrBaseline: null,
      plannedMusclesRecoveryPct: plannedRecoveryPct(list, recovery.muscles),
    });
    return {
      result: workout.computeReadiness(input),
      input,
      plan,
      muscles,
      isLoading: sleep.isLoading || training.isLoading || plan.isLoading,
    };
  }, [
    training.sets,
    training.isLoading,
    recovery.nowIso,
    recovery.muscles,
    list,
    sleep.data,
    sleep.isLoading,
    sleepTargetMin,
    ySum,
    proteinTargetG,
    plan,
  ]);
}
