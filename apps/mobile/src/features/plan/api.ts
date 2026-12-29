import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isMissingBackend } from '@/features/account/errors';
import type { NutritionTargetRow } from '@/features/nutrition/api';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { TdeeReviewRow } from './tdeeReview';

export const planKeys = {
  review: (uid: string) => ['plan', 'review', uid] as const,
  // Under 'nutrition': every change of the targets refreshes it.
  targetRows: (uid: string) => ['nutrition', 'target-rows', uid] as const,
};

/**
 * The newest weekly review of the calorie target (HLT-03, one row per Sunday), null before the first
 * one. A server without the table yet (migration not applied) counts as "no review".
 */
export function useLatestTdeeReview(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: planKeys.review(user?.id ?? 'anonymous'),
    enabled: enabled && !!user && isSupabaseConfigured,
    queryFn: async (): Promise<TdeeReviewRow | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('tdee_reviews')
        .select('*')
        .eq('user_id', user!.id)
        .order('review_date', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error && isMissingBackend(error)) return null;
      if (error) throw error;
      return data;
    },
  });
}

/**
 * The newest target rows, one that starts tomorrow included: an accepted proposal and the numbers it
 * replaced (`openAnswer`).
 */
export function useTargetRowsAround() {
  const { user } = useAuth();
  return useQuery({
    queryKey: planKeys.targetRows(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<NutritionTargetRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('nutrition_targets')
        .select('*')
        .eq('user_id', user!.id)
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(12);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Records the user's answer to a proposal, or takes it back (`undo`, within 24 hours); it changes no
 * target (`useCalorieAnswer` saves those). Resolves to false when there was nothing left to answer,
 * e.g. it was done on another device. Safe to repeat, so it is sent again quietly before it counts as
 * failed.
 */
export function useDecideTdeeReview() {
  const qc = useQueryClient();
  return useMutation({
    retry: 2,
    mutationFn: async ({ id, decision }: { id: string; decision: 'accepted' | 'declined' | 'undo' }): Promise<boolean> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('decide_tdee_review', { p_id: id, p_decision: decision });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plan', 'review'] }),
  });
}
