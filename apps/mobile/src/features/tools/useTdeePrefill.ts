import { localToday } from '@/features/coach/lib/clock';
import { useWeighIns } from '@/features/health/api';
import { useCurrentGoal, useCurrentTargets } from '@/features/nutrition/api';
import { useMyProfile } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

import { prefillFromProfile, type TdeePrefill } from './tdee';

export type TdeePrefillState = {
  prefill: TdeePrefill;
  /** Signed in with a configured backend – profile data exists and "Dùng làm mục tiêu" can save. */
  canSave: boolean;
  /** Signed in (or dev preview) – the screen shows the profile wording, not the public one. */
  signedIn: boolean;
  /** Still waiting for the first profile / weight / goal fetch. */
  loading: boolean;
  /** kcal of the target row in effect today, for the "current target" line. */
  currentKcal: number | null;
  today: string;
};

/** Profile, latest weigh-in, goal and current target for the calculators (empty when signed out). */
export function useTdeePrefill(): TdeePrefillState {
  const { user, devPreview } = useAuth();
  const today = localToday();
  const profile = useMyProfile();
  // A year of weigh-ins: the latest one is the weight to start from, however old.
  const weighIns = useWeighIns(365);
  const goal = useCurrentGoal();
  const targets = useCurrentTargets();

  const last = weighIns.data?.length ? weighIns.data[weighIns.data.length - 1] : undefined;
  const prefill = prefillFromProfile({
    profile: profile.data ?? null,
    latestWeight: last ? { date: last.date, weightKg: last.weightKg } : null,
    goal: goal.data ?? null,
    today,
  });

  return {
    prefill,
    canSave: !!user && isSupabaseConfigured,
    signedIn: !!user || devPreview,
    // `isLoading` (not `isPending`): disabled queries – signed out – stay pending forever.
    loading: profile.isLoading || weighIns.isLoading || goal.isLoading,
    currentKcal: targets.data?.current?.kcal ?? null,
    today,
  };
}
