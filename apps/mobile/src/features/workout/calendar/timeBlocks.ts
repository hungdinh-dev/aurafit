/**
 * Past workouts with the time they really happened (WRK-37), and the usual start time they give: for the
 * shared calendar (`features/calendar/blocks.ts`) and Thiết lập lịch. Pure, tested in
 * `__tests__/timeBlocks.test.ts`.
 */
import { time, workout } from '@aurafit/core';

/** A completed workout with what the calendar needs to name it. */
export interface PastWorkout {
  id: string;
  localDate: string;
  /** UTC ISO. */
  startedAt: string;
  endedAt: string | null;
  /** Name of the planned session it was started from; null for a free workout. */
  plannedName: string | null;
  /** Distinct exercises with a logged set, in no particular order. */
  exerciseSlugs: readonly string[];
  sets: number;
}

/** Usual start of the user's workouts (`workouts` in any order). */
export function usualStartOf(workouts: readonly PastWorkout[], timeZone: string): number | null {
  const starts = [...workouts]
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    .map((w) => time.localMinutesOfDay(w.startedAt, timeZone));
  return workout.usualStartMinutes(starts);
}
