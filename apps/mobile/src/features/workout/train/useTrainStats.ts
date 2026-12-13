/**
 * Train tab v2 (WRK-25): loads 60 days of sets, weights sessions and cardio plus the body data for
 * net kcal (HLT-08), and derives the 30-day statistics once per data change (`buildTrainStats`).
 * Signed out (preview): the sets on this device, no cardio, no kcal.
 */
import { health, time } from '@aurafit/core';
import { useMemo } from 'react';

import { useEnergyRange } from '@/features/energy/useDayEnergy';
import { useCardioSessions, useHrMax, useLatestWeightKg, useRestingHr } from '@/features/health/cardio';
import { useWeighIns } from '@/features/health/api';
import { parseExplanation, useCurrentGoal, useCurrentTargets } from '@/features/nutrition/api';
import { useMyProfile } from '@/features/profile/api';
import { useSetsCovering } from '@/features/recovery/useTrainingReport';
import { todayLocal, useCanSync, type ActiveProgram } from '@/features/workout/api';
import { deviceTimeZone } from '@/lib/locale';

import { useGymSessions } from './api';
import {
  WINDOW_DAYS,
  buildTrainStats,
  gymSessionsFromRows,
  gymSessionsFromSets,
  plannedUsualFallback,
  scheduleWeekdays,
  scheduledGymDates,
  weightStats,
  type EnergyBody,
} from './stats';
import { buildVolume30 } from './volume';

/** Both windows (this 30 days + the 30 before, BR-4). */
const LOAD_DAYS = 2 * WINDOW_DAYS;
/** Weigh-ins read for the trend (the health log uses the same window, so the cache is shared). */
const WEIGHT_DAYS = 90;

export function useTrainStats(program: ActiveProgram | null | undefined) {
  const canSync = useCanSync();
  const today = todayLocal();
  const tz = deviceTimeZone();
  const from = time.addDays(today, -(LOAD_DAYS - 1));

  const training = useSetsCovering(LOAD_DAYS);
  const gymRows = useGymSessions(from);
  const cardio = useCardioSessions(from, today);
  const resting = useRestingHr(from, today);
  const latestWeight = useLatestWeightKg();
  const targets = useCurrentTargets();
  const profile = useMyProfile();
  const { hrMax } = useHrMax();
  const weighIns = useWeighIns(WEIGHT_DAYS);
  const goal = useCurrentGoal();

  const bmrKcal = parseExplanation(targets.data?.current?.explanation).bmrKcal ?? null;
  const birth = profile.data?.birth_date ?? null;
  const age = birth && time.isValidLocalDate(birth) ? time.ageOn(birth, today) : null;
  const restHr = useMemo(() => health.dailyHeartRate(resting.data ?? []).at(-1)?.bpm ?? null, [resting.data]);
  const weightKg = latestWeight.data ?? null;
  const body = useMemo<EnergyBody>(
    () => ({ weightKg, bmrKcal, age, restHr, hrMax: hrMax.bpm }),
    [weightKg, bmrKcal, age, restHr, hrMax.bpm]
  );

  const windowFrom = time.addDays(today, -(WINDOW_DAYS - 1));
  const schedule = useMemo(
    () => ({
      dates: scheduledGymDates(program ?? null, windowFrom, today),
      weekdays: scheduleWeekdays(program ?? null, today),
      daysPerWeek: program?.daysPerWeek ?? null,
      rotation: program?.scheduleMode === 'rotation',
    }),
    [program, windowFrom, today]
  );
  const usualFallbackKcal = plannedUsualFallback(schedule.daysPerWeek, body);

  // Same bonus as Today (HLT-08): one range query over the 30-day window.
  const energy = useEnergyRange({ from: windowFrom, to: today });
  const energyDays = energy.days;
  const bonusByDate = useMemo(() => {
    if (!canSync || energyDays.length === 0) return undefined;
    return new Map(energyDays.map((d) => [d.day, d.bonus.bonusKcal] as const));
  }, [canSync, energyDays]);

  const sets = training.sets;
  const rows = gymRows.data;
  const cardioRows = cardio.data;
  const gymSessions = useMemo(
    () => (canSync ? gymSessionsFromRows(rows ?? [], sets, tz) : gymSessionsFromSets(sets, tz)),
    [canSync, rows, sets, tz]
  );
  const stats = useMemo(() => {
    return buildTrainStats({
      today,
      timeZone: tz,
      sets,
      gymSessions,
      cardio: canSync ? (cardioRows ?? []) : [],
      body,
      scheduled: schedule.dates,
      usualFallbackKcal,
      bonusByDate,
    });
  }, [canSync, gymSessions, sets, tz, today, cardioRows, body, schedule.dates, usualFallbackKcal, bonusByDate]);

  // Khối lượng view of the 30-day card (WRK-27): same sets, sessions, cardio and body.
  const volume = useMemo(
    () =>
      buildVolume30({
        today,
        timeZone: tz,
        sets,
        gymSessions,
        cardio: canSync ? (cardioRows ?? []) : [],
        body,
        scheduled: schedule.dates,
      }),
    [canSync, gymSessions, sets, tz, today, cardioRows, body, schedule.dates]
  );

  const targetKg = goal.data?.target_weight_kg == null ? null : Number(goal.data.target_weight_kg);
  const weighInData = weighIns.data;
  const weight = useMemo(() => weightStats(weighInData ?? [], today, targetKg), [weighInData, today, targetKg]);

  const isLoading = training.isLoading || gymRows.isLoading || cardio.isLoading;
  return {
    stats,
    volume,
    weight,
    schedule,
    today,
    /** First load of sets / sessions / cardio (tiles, calendar, mini cards). */
    isLoading,
    /** kcal also waits for the plan (BMR) and the latest weight. */
    kcalLoading: isLoading || targets.isLoading || latestWeight.isLoading || (canSync && energy.isLoading),
    weightLoading: weighIns.isLoading || goal.isLoading,
    isError: training.isError || gymRows.isError || cardio.isError,
    refetch: () => {
      training.refetch();
      void gymRows.refetch();
      void cardio.refetch();
    },
  };
}

export type TrainStatsState = ReturnType<typeof useTrainStats>;
