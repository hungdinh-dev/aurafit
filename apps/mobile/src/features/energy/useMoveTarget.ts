import { nutrition, time } from '@aurafit/core';
import { useMemo, useState } from 'react';

import { useMyProfile } from '@/features/profile/api';
import { kv } from '@/lib/storage';

import { useDaySteps, usePlannedTraining } from './api';
import { moveKcalBySource, parseWalkSetting, serializeWalkSetting, WALK_STORAGE_KEY, type WalkSetting } from './move';
import { useDayEnergy } from './useDayEnergy';
import { useEnergyBody } from './useEnergyBody';
import { useTrainingDay } from './useTrainingDay';

type LocalDate = time.LocalDate;

/**
 * The day's movement target (`nutrition.dailyMoveTarget`) with what is done so far: activity kcal
 * A(d) of the day's energy row, plus the step count when no device all-day number holds it. The
 * walk speed / incline is a device setting (`kv`), shared by the Today and Train cards.
 */
export function useMoveTarget(day: LocalDate): {
  isLoading: boolean;
  target: nutrition.MoveTarget | null;
  trainingDay: boolean;
  steps: number | null;
  /** Net kcal of the day's weights sessions / of its cardio sessions (Today "Vận động" bars). */
  gymKcal: number;
  cardioKcal: number;
  walk: WalkSetting;
  setWalk: (next: WalkSetting) => void;
} {
  const { body, isLoading: bodyLoading } = useEnergyBody();
  const profile = useMyProfile();
  const energy = useDayEnergy(day);
  const steps = useDaySteps(day);
  const planned = usePlannedTraining();
  const { trainingDay, isLoading: trainingLoading } = useTrainingDay(day);
  const [walk, setWalkState] = useState<WalkSetting>(() => parseWalkSetting(kv.getString(WALK_STORAGE_KEY)));

  const setWalk = (next: WalkSetting) => {
    const raw = serializeWalkSetting(next);
    kv.setString(WALK_STORAGE_KEY, raw);
    setWalkState(parseWalkSetting(raw));
  };

  const { gymKcal, cardioKcal } = useMemo(() => moveKcalBySource(energy.sessions), [energy.sessions]);
  const gymMinutes = planned.data?.program?.sessionMinutes ?? null;
  const heightCm = profile.data?.height_cm != null ? Number(profile.data.height_cm) : null;
  const row = energy.row;
  const stepCount = steps.data ?? null;

  const target = useMemo(() => {
    const { bmrKcal, weightKg, activityFactor } = body;
    if (bmrKcal == null || weightKg == null || activityFactor == null) return null;
    return nutrition.dailyMoveTarget({
      bmrKcal,
      activityFactor,
      weightKg,
      heightCm,
      trainingDay,
      gymMinutes,
      walk,
      done: { activeKcal: row?.activeKcal ?? 0, steps: stepCount, stepsInActive: row?.device ?? false },
    });
  }, [body, heightCm, trainingDay, gymMinutes, walk, row, stepCount]);

  return {
    isLoading: bodyLoading || profile.isLoading || energy.isLoading || steps.isLoading || trainingLoading,
    target,
    trainingDay,
    steps: stepCount,
    gymKcal,
    cardioKcal,
    walk,
    setWalk,
  };
}
