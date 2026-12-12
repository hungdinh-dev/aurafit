/**
 * Day energy hooks (HLT-08): activity kcal A(d), usual day, big-activity-day bonus and the day's
 * energy balance for a date range, assembled from range queries only (≤ 366 days stays cheap:
 * one query per table, never one per day). The 28 days before `from` are read too, because each
 * row's usual day averages the 28 days before it.
 *
 * Inputs: cardio sessions (`health_samples` cardio_session, all sources), finished weights
 * sessions (`workout_sessions`), device all-day active energy (`daily_summaries.active_kcal`,
 * raw `active_energy` samples for today / yesterday), meals (`meal_entries` → intake, logged),
 * targets (`nutrition_targets` history → TDEE and plan target in force), the planned week
 * (`programs`, `survey_responses`), body data (`useEnergyBody`) and the FR-7 setting.
 */
import { nutrition, time } from '@aurafit/core';
import { useMemo } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { useDailySummaries } from '@/features/health/api';
import { useCardioSessions } from '@/features/health/cardio';
import { useIntakeByDay } from '@/features/nutrition/api';
import { deviceTimeZone } from '@/lib/locale';

import { useGymSessions, usePlannedTraining, useRecentActiveEnergy, useTargetHistory } from './api';
import {
  buildEnergyRows,
  cardioEnergySession,
  deviceActiveByDay,
  groupSessions,
  gymEnergySession,
  plannedWeekSessions,
  type DayEnergyRow,
  type EnergySession,
} from './energyRows';
import { useActivityBonusSetting } from './useActivityBonusSetting';
import { useEnergyBody } from './useEnergyBody';

export type { DayEnergyRow, EnergySession } from './energyRows';

type LocalDate = time.LocalDate;

const NO_SESSIONS: EnergySession[] = [];

function useEnergyData(range: { from: LocalDate; to: LocalDate }) {
  const { from, to } = range;
  const today = localToday();
  const windowFrom = time.addDays(from, -nutrition.USUAL_ACTIVITY_WINDOW_DAYS);
  // Days the server has not closed yet: their active energy is only in the raw samples.
  const rawFrom = time.maxDate(windowFrom, time.addDays(today, -1));
  const rawTo = time.minDate(to, today);

  const { body, isLoading: bodyLoading } = useEnergyBody();
  const setting = useActivityBonusSetting();
  const cardio = useCardioSessions(windowFrom, to);
  const gym = useGymSessions(windowFrom, to);
  const summaries = useDailySummaries(windowFrom, to);
  const raw = useRecentActiveEnergy(rawFrom, rawTo);
  const intake = useIntakeByDay(windowFrom, to);
  const targets = useTargetHistory(from, to);
  const planned = usePlannedTraining();

  const sessionsByDay = useMemo(() => {
    const zone = deviceTimeZone();
    const items: { day: LocalDate; session: EnergySession }[] = [];
    for (const s of cardio.data ?? []) {
      const e = cardioEnergySession(s, body, zone);
      if (e) items.push({ day: s.localDate, session: e });
    }
    for (const w of gym.data ?? []) {
      const e = gymEnergySession(w, body, zone);
      if (e) items.push({ day: w.localDate, session: e });
    }
    return groupSessions(items);
  }, [cardio.data, gym.data, body]);

  const device = useMemo(() => deviceActiveByDay(summaries.data ?? [], raw.data ?? []), [summaries.data, raw.data]);

  const plannedWeek = useMemo(
    () => plannedWeekSessions({ program: planned.data?.program ?? null, survey: planned.data?.survey ?? null, body }),
    [planned.data, body],
  );

  const days = useMemo(
    () =>
      buildEnergyRows({
        from,
        to,
        sessionsByDay,
        deviceActiveByDay: device,
        intakeByDay: intake.data ?? {},
        targets: targets.data ?? [],
        enabled: setting.enabled,
        body,
        plannedWeek,
      }),
    [from, to, sessionsByDay, device, intake.data, targets.data, setting.enabled, body, plannedWeek],
  );

  return {
    // `isLoading` (not `isPending`): a disabled query (signed out) is pending forever.
    isLoading:
      bodyLoading ||
      setting.isLoading ||
      cardio.isLoading ||
      gym.isLoading ||
      summaries.isLoading ||
      raw.isLoading ||
      intake.isLoading ||
      targets.isLoading ||
      planned.isLoading,
    isError: cardio.isError || gym.isError || summaries.isError || intake.isError || targets.isError,
    days,
    sessionsByDay,
  };
}

/** One row per day in [from, to], ascending (HLT-08 BR-4 → BR-8). */
export function useEnergyRange(range: { from: LocalDate; to: LocalDate }): {
  isLoading: boolean;
  isError: boolean;
  days: DayEnergyRow[];
} {
  const { isLoading, isError, days } = useEnergyData(range);
  return { isLoading, isError, days };
}

/** The row of one day plus its sessions (cardio, weights, device), sorted by start time. */
export function useDayEnergy(day: LocalDate): {
  isLoading: boolean;
  isError: boolean;
  row: DayEnergyRow | null;
  sessions: EnergySession[];
} {
  const { isLoading, isError, days, sessionsByDay } = useEnergyData({ from: day, to: day });
  return { isLoading, isError, row: days[0] ?? null, sessions: sessionsByDay.get(day) ?? NO_SESSIONS };
}
