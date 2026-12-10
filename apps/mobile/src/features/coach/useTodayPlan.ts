/**
 * Today's training context for the score and readiness explanations (COA-01, WRK-06): the
 * session the Train tab shows for a day, adapted to the equipment picked there, plus the
 * scheduled / completed counts the training pillar uses. Same helpers as `app/(tabs)/train.tsx`
 * (workout `plan.ts`), so every screen sees the same plan.
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useActiveProgram, useGymProfile, useWorkoutSessions, type PlanSession } from '@/features/workout/api';
import { adaptSession, pickTodaySession, sampleSession } from '@/features/workout/plan';
import { useWorkoutStore } from '@/features/workout/store';

import { trainingFor } from './insights';

export interface TodayPlan {
  /** Session planned for `day` (null on a rest day or without a program). */
  planned: PlanSession | null;
  /** What "Start" trains: the planned session, the next one on a rest day, or null (template sample). */
  target: PlanSession | null;
  /** Template + rotation of the sample session used without a program. */
  sample: { templateSlug: workout.TemplateSlug; rotationIndex: number };
  hasProgram: boolean;
  isRestDay: boolean;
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

  return useMemo(() => {
    const done = sessions.data ?? [];
    const p = program.data ?? null;
    const pick = p ? pickTodaySession(p, day, done) : null;
    const planned = pick?.session ?? null;
    const target = planned ?? pick?.next ?? null;
    const sample = sampleSession(profile.equipment);
    const exercises = target ? adaptSession(target.exercises, profile.equipment).exercises : sample.exercises;
    return {
      planned,
      target,
      sample: { templateSlug: sample.templateSlug, rotationIndex: sample.rotationIndex },
      hasProgram: !!p,
      isRestDay: !!p && !planned,
      exercises,
      training: trainingFor({ day, program: p, isScheduledDay: pick?.isScheduledDay ?? false, sessions: done }),
      isLoading: program.isLoading || sessions.isLoading,
    };
  }, [day, program.data, program.isLoading, sessions.data, sessions.isLoading, profile.equipment]);
}
