/**
 * Today's training context for the score and readiness explanations (COA-01, WRK-06): the
 * session the Train tab shows for a day, adapted to the equipment picked there, plus the
 * scheduled / completed counts the training pillar uses. Same helpers as `app/(tabs)/train.tsx`
 * (workout `plan.ts`), so every screen sees the same plan.
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { useActiveProgram, useGymProfile, useWorkoutSessions, type PlanSession } from '@/features/workout/api';
import { adaptSession, pickTodaySession, sampleSession } from '@/features/workout/plan';
import { useWorkoutStore } from '@/features/workout/store';

import { localToday } from './lib/clock';
import { trainingFor } from './insights';

export interface TodayPlan {
  /** Session planned for `day` (null on a rest day or without a program). */
  planned: PlanSession | null;
  /** What "Start" trains: the planned session, the next one on a rest day, or null (template sample). */
  target: PlanSession | null;
  /** Template + rotation of the sample session used without a program. */
  sample: { templateSlug: workout.TemplateSlug; rotationIndex: number };
  hasProgram: boolean;
  /** The program had started by `day` (an earlier day has no plan, whatever `planned` projects back). */
  started: boolean;
  isRestDay: boolean;
  /** Planned session behind the day's completed workout (null: none yet, or a free workout). */
  done: PlanSession | null;
  /** Sport on the training calendar that day (code), null when there is none. */
  sport: string | null;
  /** Exercises adapted to the equipment profile picked on the Train tab. */
  exercises: workout.PlannedExercise[];
  /** Training pillar input (close-day rules). */
  training: { scheduled: number; completed: number };
  isLoading: boolean;
}

export function useTodayPlan(day: string): TodayPlan {
  const kind = useWorkoutStore((s) => s.profileKind);
  const { profile } = useGymProfile(kind);
  const program = useActiveProgram();
  // Same window (and query key) as the Train tab.
  const sessions = useWorkoutSessions(time.addDays(time.startOfWeek(day), -14));
  // WRK-24: a day the user changed (sport, busy, tired, swap, moved session) follows the calendar.
  const calendar = useTrainingCalendar(day, day, localToday());
  const calDay = calendar.byDate.get(day) ?? null;
  const calSession = calDay?.session ? (calendar.sessionById.get(calDay.session.id) ?? null) : null;

  return useMemo(() => {
    const done = sessions.data ?? [];
    const p = program.data ?? null;
    const pick = p ? pickTodaySession(p, day, done) : null;
    const planned = p && calDay?.changed ? calSession : (pick?.session ?? null);
    const target = planned ?? pick?.next ?? null;
    // Two workouts on one day: the one with the most sets (an empty session must not win).
    const workoutDone = done
      .filter((s) => s.localDate === day && s.status === 'completed')
      .sort((a, b) => b.setCount - a.setCount)[0];
    const sample = sampleSession(profile.equipment);
    const exercises = target ? adaptSession(target.exercises, profile.equipment).exercises : sample.exercises;
    return {
      planned,
      target,
      sample: { templateSlug: sample.templateSlug, rotationIndex: sample.rotationIndex },
      hasProgram: !!p,
      started: !!p && p.startedOn <= day,
      isRestDay: !!p && !planned,
      done: p?.sessions.find((s) => s.id === workoutDone?.plannedSessionId) ?? null,
      sport: calDay?.activities[0]?.sport ?? null,
      exercises,
      training: trainingFor({ day, program: p, isScheduledDay: p && calDay?.changed ? !!planned : (pick?.isScheduledDay ?? false), sessions: done }),
      isLoading: program.isLoading || sessions.isLoading || calendar.isLoading,
    };
  }, [day, program.data, program.isLoading, sessions.data, sessions.isLoading, profile.equipment, calDay, calSession, calendar.isLoading]);
}
