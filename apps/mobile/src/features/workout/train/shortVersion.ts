import { workout } from '@aurafit/core';

export interface ShortVersion {
  exercises: workout.PlannedExercise[];
  /** Real estimate, often 16 or 17: "Bản 20 phút" is only its name. */
  minutes: number;
  /** Exercises of today's session it drops. */
  leftOut: number;
  /** Every lift that works several joints is still in it. */
  keepsMain: boolean;
}

/**
 * "Bản 20 phút" (HLT-02, WRK-03) of a session as it would be trained today; null when it would not be
 * shorter. Used by the Train tab and the morning check-in, so both offer it for the same sessions.
 */
export function shortVersion(exercises: readonly workout.PlannedExercise[]): ShortVersion | null {
  if (workout.estimateSessionMinutes(exercises) <= workout.SHORT_SESSION_MIN) return null;
  const short = workout.shortSession(exercises);
  if (short.exercises.length === 0) return null;
  const kept = new Set(short.exercises.map((e) => e.exerciseSlug));
  return {
    exercises: short.exercises,
    minutes: short.minutes,
    leftOut: exercises.length - short.exercises.length,
    keepsMain: exercises.every((e) => kept.has(e.exerciseSlug) || workout.getExercise(e.exerciseSlug)?.mechanic !== 'compound'),
  };
}

/** The 20-minute version was chosen for `day`, and the session still has one: it may have been swapped since. */
export const isShortOn = (shortDate: string | null, day: string, exercises: readonly workout.PlannedExercise[]): boolean =>
  shortDate === day && shortVersion(exercises) !== null;
