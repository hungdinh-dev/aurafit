import type { nutrition } from '@aurafit/core';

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
  /** Still waiting for the first profile / weight / goal / target fetch. */
  loading: boolean;
  /** kcal of the target row in effect today, for the "current target" line. */
  currentKcal: number | null;
  /** The target row in effect today (macro / daily-needs calculators start from it). */
  currentTargets: CurrentTargets | null;
  /** Current goal as stored (`recomp` included, unlike `prefill.values.goal`). */
  goalType: nutrition.GoalType | null;
  today: string;
};

export type CurrentTargets = { kcal: number; tdeeKcal: number | null; protein_g: number; carb_g: number; fat_g: number };

const GOAL_TYPES: readonly string[] = ['lose_fat', 'maintain', 'gain_muscle', 'recomp'] satisfies nutrition.GoalType[];
const isGoalType = (v: unknown): v is nutrition.GoalType => typeof v === 'string' && GOAL_TYPES.includes(v);

/** Profile, latest weigh-in, goal and current target for the calculators (empty when signed out). */
export function useTdeePrefill(): TdeePrefillState {
  const { user, devPreview } = useAuth();
  const today = localToday();
  const profile = useMyProfile();
  // A year of weigh-ins: the latest one is the weight to start from, however old.
  const weighIns = useWeighIns(365);
  const goal = useCurrentGoal();
  const targets = useCurrentTargets();

  const current = targets.data?.current ?? null;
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
    loading: profile.isLoading || weighIns.isLoading || goal.isLoading || targets.isLoading,
    currentKcal: current?.kcal ?? null,
    currentTargets: current
      ? {
          kcal: current.kcal,
          tdeeKcal: current.tdee_kcal,
          protein_g: current.protein_g,
          carb_g: current.carb_g,
          fat_g: current.fat_g,
        }
      : null,
    goalType: isGoalType(goal.data?.goal_type) ? goal.data.goal_type : null,
    today,
  };
}
