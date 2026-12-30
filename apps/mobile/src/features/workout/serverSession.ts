/** The running session as the server has it (WRK-26). Not in api.ts: the root layout loads this at every start. */
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { ServerSession } from './sessionReconcile';
import { useWorkoutStore } from './store';

/** Mutation key while a session is being ended by hand. */
export const ENDING_SESSION = ['workout', 'ending'] as const;

export async function fetchServerSession(id: string): Promise<ServerSession | null> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('id, status, started_at, ended_at, set_logs(id, completed_at)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    startedAt: data.started_at,
    endedAt: data.ended_at,
    sets: data.set_logs.map((s) => ({ id: s.id, completedAt: s.completed_at })),
  };
}

/** Read again at every app start and focus. */
export function useRunningServerSession() {
  const { user } = useAuth();
  const id = useWorkoutStore((s) => (s.active && !s.active.local ? s.active.id : null));
  return useQuery({
    // Not under 'workout': logging and ending sets need not read it again.
    queryKey: ['workoutRunning', user?.id ?? 'anonymous', id],
    enabled: !!user && isSupabaseConfigured && !!id,
    staleTime: 0,
    queryFn: () => fetchServerSession(id!),
  });
}
