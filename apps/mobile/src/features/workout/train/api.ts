/**
 * Train tab v2 data (WRK-25) that the existing workout hooks do not read: completed weights
 * sessions with their start / end, for "giờ tập" and the net kcal of weights (HLT-08).
 * Keys start with 'workout', so finishing a session (`workoutKeys.all`) refreshes them.
 */
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { GymSessionRow } from './stats';

export const trainKeys = {
  gymSessions: (userId: string, from: string) => ['workout', 'train', 'gymSessions', userId, from] as const,
};

/** Completed weights sessions with `local_date` ≥ `fromDate`, oldest first. */
export function useGymSessions(fromDate: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: trainKeys.gymSessions(user?.id ?? 'anonymous', fromDate),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<GymSessionRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, started_at, ended_at')
        .eq('status', 'completed')
        .gte('local_date', fromDate)
        .order('local_date');
      if (error) throw error;
      return data.map((r) => ({ id: r.id, localDate: r.local_date, startedAt: r.started_at, endedAt: r.ended_at }));
    },
  });
}
