/** What the check-in needs from the account. Mounted with the sheet, so nothing loads while it is closed. */
import { coach, time } from '@aurafit/core';
import { useMemo } from 'react';

import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useSleepFor, useWeighIns, type SleepEntry } from '@/features/health/api';
import { useMeasureSamples } from '@/features/health/tracking';
import { useCurrentGoal } from '@/features/nutrition/api';
import { useActiveRest, useHideNumbers } from '@/features/rest/api';
import { useMeetings, useWeekLogs } from '@/features/week/api';
import { buildWeekFacts, factsBetween } from '@/features/week/facts';
import { useCheckinToday, usePlanWeek, useWeekFacts } from '@/features/week/hooks';
import { useGymProfile } from '@/features/workout/api';
import { clockToMin } from '@/features/workout/calendar/timeGrid';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { adaptSession } from '@/features/workout/plan';
import { displaySessionName } from '@/features/workout/split';
import { kindForDay, useWorkoutStore } from '@/features/workout/store';
import { shortVersion } from '@/features/workout/train/shortVersion';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { isSupabaseConfigured } from '@/lib/supabase';

import { NIGHT_DAYS, nightsOf, sleepDefault, weightDefault, type SleepTimes, type WeightNote } from './defaults';
import type { SavedToday } from './form';

/** Same window as the week's facts, so the rows are loaded once. */
const WEIGH_IN_DAYS = 180;
/** An answer older than this in the weekly meeting is not brought up again (our own rule). */
const FINDING_WEEKS = 8;

export interface CheckinStart {
  /** Day the check-in is for. */
  today: string;
  weight: { kg: number; note: WeightNote; daysAgo: number };
  sleep: { times: SleepTimes; note: 'usual' | 'suggested' };
  saved: SavedToday;
  hideNumbers: boolean;
  /** Without an account the form can be looked at, not saved. */
  guest: boolean;
}

function savedSleep(entry: SleepEntry | null): SleepTimes | null {
  if (!entry?.bedAt) return null;
  const timeZone = deviceTimeZone();
  const bedMin = time.localMinutesOfDay(new Date(entry.bedAt), timeZone);
  const wakeMin = entry.wakeAt
    ? time.localMinutesOfDay(new Date(entry.wakeAt), timeZone)
    : (bedMin + Math.round(entry.durationMin)) % time.MINUTES_PER_DAY;
  return { bedMin, wakeMin, asleepMin: Math.round(entry.durationMin) };
}

/** The numbers the form starts from; `start` is null while loading or when nothing could be loaded. */
export function useCheckinStart(): { start: CheckinStart | null; isLoading: boolean; retry: () => void } {
  const { user } = useAuth();
  const guest = !user || !isSupabaseConfigured;
  const today = localToday();
  const plan = usePlanWeek();
  const hide = useHideNumbers();
  const saved = useCheckinToday();
  const history = useWeighIns(WEIGH_IN_DAYS);
  const nights = useWeekLogs(time.addDays(today, -(NIGHT_DAYS - 1)), today).samples;
  // The rows behind `useCheckinToday`, which does not say why something is unknown.
  const rows = [useWeighIns(90), useSleepFor(today), useMeasureSamples('feeling', time.addDays(today, -13)), history];

  const usual = useMemo(() => {
    if (!nights.data) return [];
    const facts = buildWeekFacts(time.addDays(today, -(NIGHT_DAYS - 1)), time.addDays(today, -1), {
      samples: nights.data,
      meals: [],
      weighIns: [],
      workouts: [],
      targets: [],
      isTrainingDay: () => false,
      timeZone: deviceTimeZone(),
    });
    return nightsOf(facts, today);
  }, [nights.data, today]);

  const waiting = [...rows, nights].some((q) => q.data === undefined && q.isFetching) || plan.isLoading || hide.isLoading;
  const known = guest || (saved.known && history.data !== undefined);
  return {
    start:
      known && !waiting
        ? {
            today,
            weight: weightDefault(history.data ?? [], today, plan.since),
            sleep: sleepDefault(usual, localNowMin()),
            saved: { weightKg: saved.weightKg, sleep: savedSleep(saved.sleep), feeling: saved.feeling },
            hideNumbers: hide.hideNumbers,
            guest,
          }
        : null,
    isLoading: waiting,
    retry: () => rows.forEach((q) => void q.refetch()),
  };
}

/** Everything true today that the reply may mention. */
export function useReplyFacts(today: string) {
  const goal = useCurrentGoal();
  const rest = useActiveRest();
  const plan = usePlanWeek();
  const meetings = useMeetings();
  const weighIns = useWeighIns(WEIGH_IN_DAYS);
  const calendar = useTrainingCalendar(today, today, today);
  const gym = useGymProfile(useWorkoutStore((s) => kindForDay(s, today)));
  // Today's session being trained right now is no plan for later.
  const training = useWorkoutStore((s) => s.active !== null && localToday(new Date(s.active.startedAt)) === today);

  const { todayDay, todaySession } = calendar;
  const open = todaySession !== null && todayDay?.status !== 'done' && !todayDay?.doneWorkoutId && !training;
  const session = useMemo(
    () =>
      open && todaySession
        ? {
            name: displaySessionName(todaySession.name),
            startMin: clockToMin(todaySession.startTime),
            short: shortVersion(adaptSession(todaySession.exercises, gym.profile.equipment).exercises) !== null,
          }
        : null,
    [open, todaySession, gym.profile.equipment],
  );
  const since = time.addDays(today, -7 * FINDING_WEEKS);
  return {
    session,
    resting: rest.period !== null,
    weighIns: weighIns.data ?? [],
    surveyDay: plan.since,
    goal: goal.data ?? null,
    eatsMoreAfterShortNights: (meetings.data ?? []).some(
      (m) => m.week_start >= since && m.finding === 'sleep_kcal' && m.finding_answer === 'yes',
    ),
    isLoading: goal.isLoading || rest.isLoading || meetings.isLoading || calendar.isLoading || gym.isLoading,
  };
}

export type ReplyFacts = ReturnType<typeof useReplyFacts>;

/** Days checked in this week besides today, null until known. */
export function useCheckedDays(today: string): number | null {
  // Same range as the Plan tab, so the rows are loaded once.
  const { facts } = useWeekFacts(time.addDays(today, -(NIGHT_DAYS - 1)), today);
  if (facts.length === 0) return null;
  return factsBetween(facts, time.startOfWeek(today), time.addDays(today, -1)).filter(coach.checkedIn).length;
}
