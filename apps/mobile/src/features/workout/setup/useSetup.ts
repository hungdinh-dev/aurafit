import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { usePlannedTraining } from '@/features/energy/api';
import { deviceTimeZone } from '@/lib/locale';

import { todayLocal, useActiveProgram, useGymProfile, useTrainingPrefs, type ActiveProgram, type LeadSession } from '../api';
import { usePastWorkouts } from '../calendar/api';
import { usualStartOf } from '../calendar/timeBlocks';
import { useTrainingCalendar } from '../calendar/useTrainingCalendar';
import { useWorkoutStore } from '../store';
import { leadSessions, overridesForLead, resolveSetup, setupSessions, type SetupAccount, type SetupPlan, type SetupSession } from './model';
import { useSetupStore } from './store';

/** Workouts read back to find the usual training time (the same window as the calendar). */
const USUAL_DAYS = 60;

export interface Setup {
  today: string;
  sessions: SetupSession[];
  plan: SetupPlan;
  program: ActiveProgram | null;
  /** This week's sessions of the current program, kept when the new schedule starts next week; else null. */
  lead: LeadSession[] | null;
  surveyDays: number[];
  equipment: readonly workout.EquipmentCode[];
  equipmentProfileId: string | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/** The setup draft resolved against the account: sessions (step 1), week and program (steps 2, 3). */
export function useSetup(): Setup {
  const draft = useSetupStore();
  const today = todayLocal();
  const program = useActiveProgram();
  const planned = usePlannedTraining();
  const kind = useWorkoutStore((s) => s.profileKind);
  const gym = useGymProfile(kind);
  const prefs = useTrainingPrefs();
  const monday = time.startOfWeek(today);
  const week = useTrainingCalendar(monday, time.addDays(monday, 6), today);
  const past = usePastWorkouts(time.addDays(today, -USUAL_DAYS));

  const p = program.data ?? null;
  const survey = planned.data?.survey?.days;
  const equipment = gym.profile.equipment;
  const goal = prefs.data?.goal ?? 'maintain';
  const level = prefs.data?.level ?? null;
  const workouts = past.data;

  const resolved = useMemo(() => {
    const surveyDays = [...(survey ?? [])];
    const account: SetupAccount = {
      program: p,
      surveyDays,
      equipment,
      goal,
      level,
      usualStart: usualStartOf(workouts ?? [], deviceTimeZone()),
      today,
    };
    const sessions = setupSessions(draft, account);
    return { surveyDays, sessions, plan: resolveSetup(draft, sessions, account) };
  }, [draft, p, survey, equipment, goal, level, workouts, today]);

  const lead =
    resolved.plan.start === 'nextWeek' ? leadSessions(week.resolveWith(overridesForLead(week.overrides, today)), week.sessionById) : null;

  return {
    ...resolved,
    lead,
    today,
    program: p,
    equipment,
    equipmentProfileId: gym.profile.id,
    isLoading: program.isLoading || week.isLoading || planned.isLoading || gym.isLoading || prefs.isLoading || past.isLoading,
    // Without the program the page would offer to replace something it cannot show.
    isError: program.isError || week.isError || prefs.isError,
    refetch: () => {
      week.refetch();
      void planned.refetch();
      void prefs.refetch();
      void past.refetch();
    },
  };
}
