import { workout } from '@aurafit/core';
import { useMemo } from 'react';

import { lastLoadBySlug, useTrainingSets } from '../api';
import type { SetupSession } from './model';

/** Days read back for the last loads (shared with the reports' 35-day window). */
export const LAST_LOAD_DAYS = 35;

/**
 * What the last weeks of training add to a session being composed: the last load of each exercise,
 * and which exercises to suggest – those the user already does first (WRK-40).
 */
export function useSuggestions(equipment: readonly workout.EquipmentCode[]) {
  const training = useTrainingSets(LAST_LOAD_DAYS);
  const { last, known } = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of training.sets) if (!s.isWarmup) count.set(s.exerciseSlug, (count.get(s.exerciseSlug) ?? 0) + 1);
    return {
      last: lastLoadBySlug(training.sets),
      known: [...count].sort((a, b) => b[1] - a[1]).map(([slug]) => slug),
    };
  }, [training.sets]);
  const suggest = (session: Pick<SetupSession, 'split' | 'exercises'>) =>
    workout.suggestExercises({ split: session.split, current: session.exercises.map((e) => e.exerciseSlug), equipment, known });
  return { sets: training.sets, isLoading: training.isLoading, last, suggest };
}

/** Muscles still missing in the session, each once. */
export const gapMuscles = (list: readonly workout.ExerciseSuggestion[]) => [...new Set(list.filter((s) => s.gap).map((s) => s.muscle))];
