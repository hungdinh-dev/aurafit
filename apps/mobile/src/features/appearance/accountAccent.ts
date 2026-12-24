import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { followAccount } from '@/features/appConfig/accentLayers';
import { parseAccentChoice, type AccentChoice } from '@/features/appConfig/theme';
import { useMyProfile, type Profile } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { queryKeys } from '@/lib/queryClient';
import { assertSupabase, supabase } from '@/lib/supabase';

const MUTATION_KEY = ['profile', 'accent'] as const;

/**
 * Mounted once in the root layout: paints the signed-in account's colour (`profiles.accent`) and
 * goes back to the default on sign-out. The profile cache is the single source, so an optimistic
 * save, a rollback and a change made on another device all arrive here.
 */
export function useAccountAccentSync(): void {
  const { user, initialized } = useAuth();
  const profile = useMyProfile();
  const userId = user?.id ?? null;
  // undefined = no profile yet; a database without the column reads as "not chosen".
  const stored = profile.data === undefined ? undefined : (profile.data?.accent ?? null);
  useEffect(() => {
    if (initialized) followAccount(userId, stored);
  }, [initialized, userId, stored]);
}

type Save = { userId: string; choice: AccentChoice };

/** The account's colour and how to change it: painted at once, put back when it cannot be saved. */
export function useAccountAccent() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const profile = useMyProfile();
  const userId = user?.id ?? null;

  const save = useMutation({
    mutationKey: MUTATION_KEY,
    // Taps in quick succession are saved in order; the last one wins.
    scope: { id: 'profile-accent' },
    mutationFn: async ({ userId: id, choice }: Save) => {
      assertSupabase();
      const { error } = await supabase.from('profiles').update({ accent: choice }).eq('user_id', id);
      if (error) throw error;
    },
    onMutate: async ({ userId: id, choice }) => {
      const key = queryKeys.profile(id);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Profile | null>(key)?.accent ?? null;
      qc.setQueryData<Profile | null>(key, (p) => (p ? { ...p, accent: choice } : p));
      return { previous };
    },
    onError: (_error, { userId: id, choice }, context) => {
      qc.setQueryData<Profile | null>(queryKeys.profile(id), (p) =>
        // A later pick is already on screen: leave it.
        p && p.accent === choice ? { ...p, accent: context?.previous ?? null } : p,
      );
    },
    onSettled: (_data, _error, { userId: id }) => {
      // Only after the last queued save, or the refetch would undo the one still waiting.
      if (qc.isMutating({ mutationKey: MUTATION_KEY }) === 1) return qc.invalidateQueries({ queryKey: queryKeys.profile(id) });
    },
  });

  return {
    /** False until the profile is here (or signed out): nothing to choose for yet. */
    ready: !!userId && !!profile.data,
    choice: parseAccentChoice(profile.data?.accent),
    saving: useIsMutating({ mutationKey: MUTATION_KEY }) > 0,
    failed: save.isError ? { choice: save.variables.choice } : null,
    pick: (choice: AccentChoice) => {
      if (userId) save.mutate({ userId, choice });
    },
  };
}
