/**
 * Data of the weekly report (WRK-44) and of the muscle strength screens (WRK-45): sets of completed
 * workouts only. A cancelled workout keeps its sets on the server, they must not count.
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useSetsCovering, useTimeZone } from '@/features/recovery/useTrainingReport';
import { todayLocal, useActiveProgram, useCanSync, useCompletedSessions, useEarlierSets, useGymProfile } from '@/features/workout/api';
import { displaySessionName } from '@/features/workout/split';
import { useWorkoutStore } from '@/features/workout/store';
import { gymSessionsFromRows, gymSessionsFromSets } from '@/features/workout/train/stats';

import { planDay, scheduledWeek, usualWeek } from './weekPlan';

/** Shortest range loaded: shared with the 60 days of the Progress tab. */
const MIN_DAYS = 60;

/** Sets of the completed workouts of at least the last `days` days. */
export function useCompletedSets(days: number) {
  const canSync = useCanSync();
  const training = useSetsCovering(Math.max(days, MIN_DAYS));
  const sessions = useCompletedSessions(Math.max(days, MIN_DAYS));
  const rows = sessions.data;
  const all = training.sets;
  const sets = useMemo(() => {
    if (!canSync) return all;
    const done = new Set((rows ?? []).map((r) => r.id));
    return all.filter((s) => s.sessionId !== undefined && done.has(s.sessionId));
  }, [canSync, all, rows]);
  return {
    sets,
    rows,
    isLoading: training.isLoading || sessions.isLoading,
    isError: training.isError || sessions.isError,
    refetch: () => {
      training.refetch();
      if (canSync) void sessions.refetch();
    },
  };
}

export function useWeekReport(week: string) {
  const canSync = useCanSync();
  const tz = useTimeZone();
  const today = todayLocal();
  const { sets, rows, ...state } = useCompletedSets(time.diffDays(time.addDays(week, -7), today) + 1);
  const program = useActiveProgram();
  const kind = useWorkoutStore((s) => s.profileKind);
  const { profile } = useGymProfile(kind);
  const active = program.data ?? null;

  const { report, tips, timed, loads } = useMemo(() => {
    const planned = new Map((rows ?? []).flatMap((r) => (r.planned ? [[r.id, r.planned] as const] : [])));
    const timed = canSync ? gymSessionsFromRows(rows ?? [], sets, tz) : gymSessionsFromSets(sets, tz);
    const end = time.addDays(week, 6);
    const inWeek = timed.filter((s) => s.date >= week && s.date <= end);
    const scheduled = scheduledWeek(active, week);
    const plan = scheduled
      ? workout.resolvePlan(
          inWeek.flatMap((s) => {
            const p = planned.get(s.id);
            return p ? [planDay(p, s.date)] : [];
          }),
          scheduled
        )
      : null;
    const result = workout.weekReport({
      week,
      today,
      sets,
      sessions: timed.map((s) => {
        const p = planned.get(s.id);
        return {
          id: s.id,
          date: s.date,
          minutes: s.durationMin,
          plannedId: p?.id ?? null,
          name: p ? displaySessionName(p.name) : null,
          plannedSets: p ? p.exercises.reduce((n, e) => n + e.sets, 0) : null,
        };
      }),
      plan,
    });
    // Hints look at the coming week: only for the running week and the one that just ended.
    const fresh = week >= time.addDays(time.startOfWeek(today), -7);
    return {
      report: result,
      timed,
      loads: workout.weekLoads({ week, sets, sessions: timed }),
      tips: fresh ? workout.weekTips(result, usualWeek(active, time.addDays(week, 7)), profile.equipment) : [],
    };
  }, [canSync, rows, sets, tz, week, today, active, profile.equipment]);

  // Not in the loaded range: look further back before calling an exercise new.
  const unseen = canSync ? loads.fresh.map((e) => e.slug) : [];
  const earlier = useEarlierSets(unseen, week);
  const older = earlier.data;
  const checked = useMemo(
    () =>
      older?.sets.length
        ? workout.weekLoads({ week, sets: [...sets, ...older.sets], sessions: [...timed, ...older.sessions] })
        : loads,
    [older, week, sets, timed, loads]
  );

  return {
    report,
    tips,
    /** Loads against the last time and new exercises; null until the older sets are checked. */
    loads: {
      data: unseen.length === 0 || older ? checked : null,
      isError: earlier.isError,
      refetch: () => void earlier.refetch(),
    },
    isLoading: state.isLoading || program.isLoading,
    isError: state.isError || program.isError,
    refetch: () => {
      state.refetch();
      if (canSync) void program.refetch();
    },
  };
}
