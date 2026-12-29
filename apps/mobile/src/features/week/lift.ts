/**
 * The one exercise the weekly meeting talks about (HLT-07): the lift that gained most this week, next
 * to the time before and to the first week of the plan it was trained in. Pure, tested.
 */
import { time, workout } from '@aurafit/core';

export interface LiftCompare {
  slug: string;
  metric: workout.LoadMetric;
  now: number;
  /** The last time before this week, however long ago. */
  before: number | null;
  /** The week it was first trained in; null when that is also the time before. */
  first: number | null;
}

export function pickLift(input: {
  /** Monday. */
  week: string;
  planStart: string;
  sets: readonly workout.SetLog[];
  /** Completed workouts with their local date. */
  sessions: readonly { id: string; date: string }[];
}): LiftCompare | null {
  const { week, planStart, sets, sessions } = input;
  // Sorted by core: what went up comes first.
  const top = workout.weekLoads({ week, sets, sessions }).changes[0];
  if (!top || top.delta === null) return null;
  const { slug, now } = top;
  return { slug, metric: now.metric, now: now.value, before: top.before?.value ?? null, first: firstValue() };

  function firstValue(): number | null {
    const dateOf = new Map(sessions.map((s) => [s.id, s.date]));
    const dates = sets.flatMap((s) => {
      const date = s.exerciseSlug === slug && s.sessionId ? dateOf.get(s.sessionId) : undefined;
      return date && date >= planStart && date < week ? [date] : [];
    });
    if (dates.length === 0) return null;
    const firstWeek = time.startOfWeek(dates.reduce(time.minDate));
    if (firstWeek === time.startOfWeek(dates.reduce(time.maxDate))) return null;
    const { changes, fresh } = workout.weekLoads({ week: firstWeek, sets, sessions });
    const then = [...changes, ...fresh].find((e) => e.slug === slug)?.now;
    return then?.metric === now.metric ? then.value : null;
  }
}
