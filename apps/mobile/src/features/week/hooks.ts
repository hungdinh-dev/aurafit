/**
 * The week as the screens need it: where the user is in the 12 weeks, what each day holds, the tasks
 * and how far they are, when the next meeting is. Rules are core's (`coach/planWeek`, `weeklyTasks`,
 * `weekReview`); these hooks only bring the rows together.
 */
import { coach, time, workout } from '@aurafit/core';
import { useMemo } from 'react';

import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { usePlannedTraining } from '@/features/energy/api';
import { useSleepFor, useWeighIns } from '@/features/health/api';
import { useMeasureSamples } from '@/features/health/tracking';
import { useCurrentTargets } from '@/features/nutrition/api';
import { useLastSurveyAnswers } from '@/features/onboarding/api';
import { scheduledWeek } from '@/features/progress/weekPlan';
import { useEquipmentProfiles } from '@/features/workout/api';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { displaySessionName } from '@/features/workout/split';
import { deviceTimeZone } from '@/lib/locale';

import { useGoalStarts, useMeetings, useTargetRows, useWeekLogs, useWeeklyPlans } from './api';
import { bedtimesOf, buildWeekFacts, factsBetween } from './facts';

/** Same window as the score: the water target follows the last weigh-in, however old within it. */
const WEIGH_IN_DAYS = 180;
/** Nights behind "your usual bedtime". */
const BEDTIME_DAYS = 21;

/** Where the user is in the 12 weeks; `week` is null without a goal. */
export function usePlanWeek() {
  const today = localToday();
  const goals = useGoalStarts();
  const start = useMemo(() => (goals.data ? coach.planStart(goals.data, today) : null), [goals.data, today]);
  return {
    today,
    start,
    /** Day of the very first goal: before it the user was not here, so nothing is asked about it. */
    since: goals.data?.at(-1)?.effectiveFrom ?? null,
    week: start ? coach.planWeekOf(start, today) : null,
    isLoading: goals.isLoading,
    isError: goals.isError,
  };
}

/** What every day of `from` … `to` holds, live. Empty while loading or signed out, and when a part of it failed to load. */
export function useWeekFacts(from: string, to: string, enabled = true) {
  const today = localToday();
  const { meals, samples } = useWeekLogs(from, to, enabled);
  const weighIns = useWeighIns(WEIGH_IN_DAYS);
  const targets = useTargetRows();
  const calendar = useTrainingCalendar(from, to, today);
  const planned = usePlannedTraining();
  const { program, byDate, done } = calendar;
  const survey = planned.data?.survey ?? null;
  // Without the workouts or the plan a day would read as "not trained".
  const isTrainingKnown = calendar.isReady && planned.data !== undefined;

  const facts = useMemo(() => {
    if (!enabled || !isTrainingKnown || !meals.data || !samples.data || !targets.data || !weighIns.data) return [];
    const trained = new Set(done.map((s) => s.localDate));
    return buildWeekFacts(from, to, {
      meals: meals.data,
      samples: samples.data,
      weighIns: weighIns.data,
      workouts: done.map((s) => s.localDate),
      targets: targets.data,
      isTrainingDay: (day) =>
        workout.isTrainingDay({
          day,
          trained: trained.has(day),
          program: program ? { planned: program.startedOn <= day && !!byDate.get(day)?.session } : null,
          survey,
        }),
      timeZone: deviceTimeZone(),
    });
  }, [enabled, isTrainingKnown, from, to, meals.data, samples.data, targets.data, weighIns.data, done, program, byDate, survey]);

  const parts = [meals, samples, targets, weighIns, calendar, planned];
  return {
    facts,
    isLoading: enabled && parts.some((q) => q.isLoading),
    isError: enabled && parts.some((q) => q.isError),
  };
}

/**
 * Sessions on the training calendar in the week of Monday `weekStart`, after the user's changes.
 * `from`: leave out the days before it.
 */
export function usePlannedWeek(weekStart: string, from = weekStart) {
  const calendar = useTrainingCalendar(weekStart, time.addDays(weekStart, 6), localToday());
  const { program, days } = calendar;
  const names = useMemo(() => {
    // A rotation has no fixed days: its past sessions are not on the calendar.
    if (program?.scheduleMode === 'rotation') return (scheduledWeek(program, weekStart) ?? []).flatMap((d) => (d.name && (d.date === null || d.date >= from) ? [d.name] : []));
    return days.flatMap((d) => (d.session && d.date >= from ? [displaySessionName(d.session.name)] : []));
  }, [program, days, weekStart, from]);
  const { isReady: isKnown, isLoading, isError } = calendar;
  return { names, count: names.length, hasProgram: program !== null, isKnown, isLoading, isError };
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []);

/** The survey answers the plan speaks about; the most important focus comes first. */
export function useSurveyFocus() {
  const answers = useLastSurveyAnswers(true);
  const data = answers.data;
  const focus = useMemo(() => strings(data?.focus), [data]);
  const { isLoading, isError } = answers;
  return { focus, obstacle: typeof data?.obstacle === 'string' ? data.obstacle : null, isKnown: data !== undefined, isLoading, isError };
}

/**
 * Tasks of the week of Monday `weekStart`: the ones saved for it, else the last ones saved before it,
 * else core's defaults. Nothing is stored until the user changes something.
 */
export function useWeekTasks(weekStart: string) {
  const plans = useWeeklyPlans();
  const planned = usePlannedWeek(weekStart);
  const targets = useCurrentTargets();
  const survey = useSurveyFocus();
  const { focus } = survey;
  const saved = plans.data?.find((p) => p.weekStart <= weekStart)?.tasks ?? null;
  const hasProteinTarget = (targets.data?.current?.protein_g ?? 0) > 0;

  /** As stored; `tasks` is the same list resolved against the calendar. */
  const stored = useMemo(
    () => saved ?? coach.defaultWeeklyTasks({ plannedSessions: planned.count, hasProteinTarget, focus }),
    [saved, planned.count, hasProteinTarget, focus],
  );
  const tasks = useMemo(() => coach.resolveWeeklyTasks(stored, planned.count), [stored, planned.count]);
  // What the tasks are made of. Without one of these the defaults would be other tasks than yesterday.
  const parts = saved ? [planned] : [planned, targets, survey];
  return {
    stored,
    tasks,
    planned,
    isKnown: plans.data !== undefined && planned.isKnown && (saved !== null || (targets.data !== undefined && survey.isKnown)),
    isLoading: plans.isLoading || parts.some((q) => q.isLoading),
    isError: plans.isError || parts.some((q) => q.isError),
  };
}

/** This week for the Plan tab: its tasks with their progress, and the usual bedtimes. */
export function useThisWeek() {
  const today = localToday();
  const weekStart = time.startOfWeek(today);
  const plan = useWeekTasks(weekStart);
  const recent = useWeekFacts(time.addDays(today, -(BEDTIME_DAYS - 1)), today);
  const facts = useMemo(() => factsBetween(recent.facts, weekStart, today), [recent.facts, weekStart, today]);
  const progress = useMemo(() => plan.tasks.map((task) => coach.weeklyTaskProgress(task, facts)), [plan.tasks, facts]);
  const bedtimes = useMemo(() => bedtimesOf(recent.facts), [recent.facts]);
  return {
    weekStart,
    stored: plan.stored,
    progress,
    planned: plan.planned,
    facts,
    /** The last 21 days, today included. */
    recent: recent.facts,
    bedtimes,
    /** False when a part of it could not be loaded: then the tasks or their progress would be wrong. */
    isKnown: plan.isKnown && recent.facts.length > 0,
    isLoading: plan.isLoading || recent.isLoading,
  };
}

/** The meeting to hold now (`due`) and the Sunday of the next one. Both null until known, or without a plan. */
export function useWeeklyMeeting() {
  const plan = usePlanWeek();
  const meetings = useMeetings();
  const { today, start } = plan;
  const rows = meetings.data ?? null;
  const doneWeeks = rows?.map((m) => m.week_start) ?? [];
  const ready = rows !== null && start !== null;
  return {
    due: ready ? coach.meetingDue({ today, nowMin: localNowMin(), planStart: start, doneWeeks }) : null,
    next: ready ? coach.nextMeetingDate({ today, planStart: start, doneWeeks }) : null,
    meetings: rows ?? [],
    isLoading: plan.isLoading || meetings.isLoading,
  };
}

/** What this morning already has, from any screen or device. */
export function useCheckinToday() {
  const today = localToday();
  const weighIns = useWeighIns(90);
  const sleep = useSleepFor(today);
  const feelings = useMeasureSamples('feeling', time.addDays(today, -13));
  const weighed = (weighIns.data ?? []).filter((w) => w.date === today).at(-1);
  const feeling = feelings.data?.find((f) => f.local_date === today) ?? null;
  const known = !!weighIns.data && sleep.data !== undefined && !!feelings.data;
  return {
    /** False until everything is known: never ask for something that is there. */
    known,
    checkedIn: !!weighed || !!sleep.data || !!feeling,
    weightKg: weighed?.weightKg ?? null,
    sleep: sleep.data ?? null,
    feeling: feeling?.value ?? null,
  };
}

/** "7 ngày đầu" (ONB-06): each step is done as soon as the app sees it, in any order. */
export function useFirstWeekSteps(planStart: string, enabled: boolean) {
  const today = localToday();
  const { facts, isLoading } = useWeekFacts(planStart, today, enabled);
  const places = useEquipmentProfiles();
  const waist = useMeasureSamples('waist', planStart);
  const meetings = useMeetings();
  const steps = useMemo(
    () =>
      coach.firstWeekSteps({
        first_food: facts.some((f) => f.kcal !== null),
        // The survey saves a weight on day one: that alone is not a check-in.
        first_checkin: facts.some((f) => f.sleepMin !== null || f.feeling !== null || (f.weightKg !== null && f.date > planStart)),
        first_workout: facts.some((f) => f.workouts > 0),
        three_meals: facts.some((f) => (['breakfast', 'lunch', 'dinner'] as const).every((s) => f.slots.includes(s))),
        equipment: (places.data?.length ?? 0) > 0,
        waist: (waist.data?.length ?? 0) > 0,
        first_meeting: (meetings.data?.length ?? 0) > 0,
      }),
    [facts, planStart, places.data, waist.data, meetings.data],
  );
  return {
    steps,
    /** False when a part could not be loaded: a step that is done would read as open. */
    isKnown: facts.length > 0 && !!places.data && !!waist.data && !!meetings.data,
    isLoading: enabled && (isLoading || places.isLoading || waist.isLoading || meetings.isLoading),
  };
}
