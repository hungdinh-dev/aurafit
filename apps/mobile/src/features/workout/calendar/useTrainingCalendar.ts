import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useActiveProgram, useCanSync, useWorkoutSessions, type ActiveProgram, type PlanSession, type SessionRow } from '../api';
import { pickTodaySession } from '../plan';
import { splitTag, type SplitTag } from '../split';
import { useDayOverrides, useRecurringActivities } from './api';
import { toCalendarProgram } from './model';

export interface TrainingCalendar {
  days: workout.CalendarDay[];
  byDate: Map<string, workout.CalendarDay>;
  program: ActiveProgram | null;
  /** Planned session by id (exercises for the day cards). */
  sessionById: Map<string, PlanSession>;
  /** Push / Pull / Legs, Upper / Lower or Full of each planned session (WRK-29). */
  tagBySession: Map<string, SplitTag>;
  /** Completed workouts, for what was really logged on a day (`loggedSets`). */
  done: SessionRow[];
  /** `today`'s day (when in range) and its planned session after changes. */
  todayDay: workout.CalendarDay | null;
  todaySession: PlanSession | null;
  overrides: workout.CalendarOverride[];
  recurring: workout.RecurringActivity[];
  /** The same days with other overrides / weekly sports (preview before saving). */
  resolveWith: (overrides: readonly workout.CalendarOverride[], recurring?: readonly workout.RecurringActivity[]) => workout.CalendarDay[];
  /** Everything the days are made of is loaded (without it a past session would read as missed). Signed out: always. */
  isReady: boolean;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * Calendar days `from` … `to` (WRK-23): the active program laid on dates with the user's changes
 * (WRK-24), fixed weekly sports and completed workouts. Overrides are read from the program start
 * so a "shift" earlier in the program still moves later sessions.
 */
export function useTrainingCalendar(from: string, to: string, today: string): TrainingCalendar {
  const canSync = useCanSync();
  const program = useActiveProgram();
  const p = program.data ?? null;
  const doneFrom = p && p.startedOn < from ? p.startedOn : from;
  const sessions = useWorkoutSessions(doneFrom);
  const overrides = useDayOverrides(p ? (p.startedOn < from ? p.startedOn : from) : time.addDays(from, -60));
  const recurring = useRecurringActivities();

  const computed = useMemo(() => {
    const done: SessionRow[] = (sessions.data ?? []).filter((s) => s.status === 'completed');
    const rotationTodayDue = p?.scheduleMode === 'rotation' ? pickTodaySession(p, today, done).session !== null : undefined;
    const input: Omit<workout.CalendarInput, 'overrides' | 'recurring'> = {
      program: p ? toCalendarProgram(p) : null,
      from,
      to,
      today,
      done: done.map((d) => ({ id: d.id, localDate: d.localDate, plannedSessionId: d.plannedSessionId, sets: d.setCount })),
      rotationTodayDue,
    };
    const resolveWith = (
      o: readonly workout.CalendarOverride[],
      r: readonly workout.RecurringActivity[] = recurring.data ?? []
    ) => workout.resolveCalendar({ ...input, overrides: o, recurring: r });
    const days = resolveWith(overrides.data ?? []);
    const byDate = new Map(days.map((d) => [d.date, d] as const));
    const sessionById = new Map((p?.sessions ?? []).map((s) => [s.id, s] as const));
    const tagBySession = new Map((p?.sessions ?? []).map((s) => [s.id, splitTag(s, p?.split ?? null)] as const));
    const todayDay = byDate.get(today) ?? null;
    return {
      days,
      resolveWith,
      byDate,
      sessionById,
      tagBySession,
      done,
      todayDay,
      todaySession: todayDay?.session ? (sessionById.get(todayDay.session.id) ?? null) : null,
    };
  }, [p, sessions.data, overrides.data, recurring.data, from, to, today]);

  return {
    ...computed,
    program: p,
    overrides: overrides.data ?? [],
    recurring: recurring.data ?? [],
    isReady: !canSync || [program, sessions, overrides, recurring].every((q) => q.data !== undefined),
    isLoading: program.isLoading || sessions.isLoading || overrides.isLoading || recurring.isLoading,
    isError: program.isError || sessions.isError || overrides.isError || recurring.isError,
    refetch: () => {
      void program.refetch();
      void sessions.refetch();
      void overrides.refetch();
      void recurring.refetch();
    },
  };
}
