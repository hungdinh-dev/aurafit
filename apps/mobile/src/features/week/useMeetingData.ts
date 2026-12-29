/**
 * Everything the weekly meeting (HLT-07) shows about the week of Monday `weekStart`: how well it was
 * logged, what got better, one pattern worth noticing, and the tasks to choose from. The numbers are
 * core's (`coach/weekReview`, `weeklyTasks`); this hook reads and combines the rows.
 */
import { coach, health, time } from '@aurafit/core';
import { useMemo } from 'react';

import { useWeighIns } from '@/features/health/api';
import { parseExplanation, useCurrentGoal, useCurrentTargets } from '@/features/nutrition/api';
import { useCompletedSets } from '@/features/progress/useWeekReport';

import { useIntakeMarks, useMeetings } from './api';
import { bedtimesOf, factsBetween } from './facts';
import { usePlanWeek, usePlannedWeek, useWeekFacts, useWeekTasks } from './hooks';
import { pickLift } from './lift';
import { hiddenFindings, withoutSkipped } from './meeting';

/** Weeks of days a pattern is looked for in. */
const FINDING_WEEKS = 8;
const BEDTIME_DAYS = 21;
/** A trend older than this says nothing about the week before. */
const TREND_FRESH_DAYS = 14;

export function useMeetingData(weekStart: string) {
  const weekEnd = time.addDays(weekStart, 6);
  const plan = usePlanWeek();
  const { today, start, since } = plan;
  const planStart = start ?? weekStart;
  const planWeek = start ? coach.planWeekOf(start, weekStart) : null;
  const until = time.minDate(weekEnd, today);

  const from = time.addDays(weekEnd, -(FINDING_WEEKS * 7 - 1));
  const recent = useWeekFacts(from, until);
  const marks = useIntakeMarks(from, weekEnd);

  // The first week of the plan, when it is another week than the two compared.
  const firstStart = planWeek?.firstMonday ?? weekStart;
  const hasFirst = firstStart < time.addDays(weekStart, -7);
  const early = useWeekFacts(firstStart, time.addDays(firstStart, 6), hasFirst && firstStart < from);

  const meetings = useMeetings();
  const goal = useCurrentGoal();
  const targets = useCurrentTargets();
  const age = time.diffDays(planStart, today) + 1;
  const weighIns = useWeighIns(Math.max(180, age + TREND_FRESH_DAYS));
  const training = useCompletedSets(age);
  const tasks = useWeekTasks(weekStart);
  const nextWeek = usePlannedWeek(time.addDays(weekStart, 7));

  const current = targets.data?.current ?? null;
  const goalType = (goal.data?.goal_type ?? null) as Parameters<typeof coach.weekComparison>[0]['goal'];
  const markOf = marks.data;

  const data = useMemo(() => {
    const answered = markOf ?? {};
    const known = withoutSkipped(recent.facts, answered);
    const week = factsBetween(known, weekStart, weekEnd);
    const ctx = { bmrKcal: parseExplanation(current?.explanation).bmrKcal ?? null, targetKcal: current?.kcal ?? null };

    // 1. The days since the user is here, as logged: a day left out keeps its food in the diary.
    const kcalOn = new Map(recent.facts.map((f) => [f.date, f.kcal]));
    const days = coach.weekDayStates(
      time
        .weekDates(weekStart)
        .filter((date) => since === null || date >= since)
        .map((date) => ({ date, kcal: kcalOn.get(date) ?? null, mark: answered[date] ?? null })),
      { today, ...ctx },
    );
    const loggedDays = days.filter((d) => d.state === 'logged' || d.state === 'confirmed').length;
    const weighed = week.filter((f) => f.weightKg !== null).length;
    const nights = week.filter((f) => f.sleepMin !== null).length;

    // 2. Against the week before and the start.
    const weights = health.dailyWeights(weighIns.data ?? []);
    const trend = health.weightTrend(weights, { until: today });
    const before = time.addDays(weekStart, -1);
    const freshBefore = weights.some((w) => w.date <= before && w.date > time.addDays(before, -TREND_FRESH_DAYS));
    const firstTrend = health.trendOn(trend, planStart) ?? trend[0]?.trendKg ?? null;
    const rows = coach.weekComparison({
      facts: week,
      previous: factsBetween(known, time.addDays(weekStart, -7), before),
      firstWeek: hasFirst ? (firstStart < from ? early.facts : factsBetween(known, firstStart, time.addDays(firstStart, 6))) : null,
      goal: goalType,
      trendNowKg: weighed > 0 ? health.trendOn(trend, until) : null,
      trendBeforeKg: freshBefore ? health.trendOn(trend, before) : null,
      trendFirstKg: hasFirst ? firstTrend : null,
      lift: pickLift({
        week: weekStart,
        planStart,
        sets: training.sets,
        sessions: (training.rows ?? []).map((r) => ({ id: r.id, date: r.localDate })),
      }),
    });

    // 3. One pattern, from finished days only.
    const finding = coach.weekFinding(
      known.filter((f) => f.date < today),
      {
        exclude: hiddenFindings(meetings.data ?? [], weekStart),
        completeDay: (f) => (f.kcal !== null && answered[f.date] === 'complete') || coach.looksComplete(f, ctx),
      },
    );

    // 4. The tasks of the week.
    const progress = tasks.tasks.map((task) => coach.weeklyTaskProgress(task, factsBetween(recent.facts, weekStart, weekEnd)));
    return {
      days,
      loggedDays,
      weighIns: weighed,
      nights,
      enough: coach.weekIsEnough({ loggedDays }),
      rows,
      note: coach.comparisonNote(rows, goalType),
      finding,
      progress,
      tally: coach.weekTally(progress),
      bedtimes: bedtimesOf(recent.facts.slice(-BEDTIME_DAYS)),
    };
  }, [
    recent.facts, early.facts, markOf, weekStart, weekEnd, until, today, since, from, planStart, firstStart, hasFirst,
    current, goalType, weighIns.data, training.sets, training.rows, meetings.data, tasks.tasks,
  ]);

  const parts = [plan, recent, early, marks, meetings, goal, targets, weighIns, training, tasks, nextWeek];
  return {
    ...data,
    weekStart,
    weekEnd,
    today,
    /** Week and round of the 12 weeks; null without a goal. */
    planWeek,
    /** The user started in this week: few days are normal, not a busy week. */
    isFirstWeek: since !== null && since >= weekStart,
    goalType,
    /** This week's tasks as stored (`tasksOfChoice` takes these) and next week's sessions. */
    storedTasks: tasks.stored,
    plannedNext: nextWeek.count,
    meetings: meetings.data ?? [],
    isLoading: parts.some((q) => q.isLoading),
    isError: parts.some((q) => q.isError),
  };
}

export type MeetingData = ReturnType<typeof useMeetingData>;
