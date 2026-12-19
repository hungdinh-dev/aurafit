/**
 * WRK-33 – the suggested week from the survey's training days (Q8), shared by the Train tab's notice
 * bell and Lịch tập (L1b). The template choice and day layout live in `@aurafit/core` (`suggestWeek`).
 */
import { workout } from '@aurafit/core';
import { useMemo } from 'react';

import { usePlannedTraining } from '@/features/energy/api';

import { todayLocal, useActiveProgram, useGymProfile } from './api';
import { suggestionState, type SuggestionState } from './schedule';
import { useWorkoutStore } from './store';

export interface ScheduleSuggestion {
  suggestion: workout.WeekSuggestion;
  /** Days chosen in the last survey (empty when none). */
  surveyDays: number[];
  state: SuggestionState;
  isLoading: boolean;
}

/** `days`: weekdays picked on Lịch tập instead of the survey's (null = the survey's). */
export function useScheduleSuggestion(days: readonly number[] | null = null): ScheduleSuggestion {
  const planned = usePlannedTraining();
  const program = useActiveProgram();
  const kind = useWorkoutStore((s) => s.profileKind);
  const gym = useGymProfile(kind);
  const today = todayLocal();
  const surveyDays = useMemo(() => workout.normalizeWeekdays(planned.data?.survey?.days), [planned.data]);
  const equipment = gym.profile.equipment;
  const suggestion = useMemo(
    () => workout.suggestWeek({ weekdays: days ?? surveyDays, availableEquipment: equipment }),
    [days, surveyDays, equipment]
  );
  const state = suggestionState(program.data ?? null, suggestion, today);
  return { suggestion, surveyDays, state, isLoading: planned.isLoading || program.isLoading || gym.isLoading };
}

/** Split tag of a suggested day's session focus (pill / label key `calendar.tag.<tag>`). */
export function focusTag(focus: workout.SessionFocus): 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' {
  return focus === 'full_body' ? 'full' : focus;
}
