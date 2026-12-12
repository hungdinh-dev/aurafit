import { health, time } from '@aurafit/core';
import { useMemo } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { useHrMax, useLatestWeightKg, useRestingHr } from '@/features/health/cardio';
import { parseExplanation, useCurrentTargets } from '@/features/nutrition/api';
import { useMyProfile } from '@/features/profile/api';

import { energyBodyFrom, type EnergyBody } from './energyRows';

/** Resting HR older than this is not used for the heart-rate method. */
const REST_HR_LOOKBACK_DAYS = 60;

/**
 * Current body data for every session estimate (cardio log, session lists, gym summary, energy
 * rows): weight, Mifflin BMR, age, latest resting HR, HRmax in use and the activity factor.
 */
export function useEnergyBody(): { body: EnergyBody; isLoading: boolean } {
  const today = localToday();
  const profile = useMyProfile();
  const weight = useLatestWeightKg();
  const targets = useCurrentTargets();
  const resting = useRestingHr(time.addDays(today, -REST_HR_LOOKBACK_DAYS), today);
  const { hrMax } = useHrMax();
  const explanation = targets.data?.current?.explanation;
  const restHr = useMemo(() => health.dailyHeartRate(resting.data ?? []).at(-1)?.bpm ?? null, [resting.data]);
  const body = useMemo(
    () =>
      energyBodyFrom({
        profile: profile.data ?? null,
        weightKg: weight.data ?? null,
        explanation: parseExplanation(explanation),
        today,
        restHr,
        hrMax: hrMax.bpm,
      }),
    [profile.data, weight.data, explanation, today, restHr, hrMax.bpm],
  );
  return { body, isLoading: profile.isLoading || weight.isLoading || targets.isLoading };
}
