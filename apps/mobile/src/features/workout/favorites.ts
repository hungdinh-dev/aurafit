/**
 * Favourite exercises (library v2): each account keeps its own list in `exercise_favorites`, so the
 * library can show them first and the user does not search again before every workout.
 * Signed out (preview), the list lives on this device only.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/lib/auth';
import { kv } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

const LOCAL_KEY = 'aurafit.exercise-favorites';

const favoritesKey = (owner: string) => ['workout', 'favorites', owner] as const;

function readLocal(): string[] {
  try {
    const parsed: unknown = JSON.parse(kv.getString(LOCAL_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

/** Newest first; a slug appears once. */
export function toggleSlug(list: readonly string[], slug: string, on: boolean): string[] {
  const rest = list.filter((s) => s !== slug);
  return on ? [slug, ...rest] : rest;
}

export function useFavoriteExercises() {
  const { user } = useAuth();
  const remote = !!user && isSupabaseConfigured;
  const owner = remote ? user.id : 'local';
  const qc = useQueryClient();
  const key = favoritesKey(owner);

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<string[]> => {
      if (!remote) return readLocal();
      const { data, error } = await supabase
        .from('exercise_favorites')
        .select('exercise_slug')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map((r) => r.exercise_slug);
    },
    staleTime: 5 * 60_000,
  });

  const mutation = useMutation({
    mutationFn: async ({ slug, on }: { slug: string; on: boolean }) => {
      if (!remote) {
        kv.setString(LOCAL_KEY, JSON.stringify(toggleSlug(readLocal(), slug, on)));
        return;
      }
      if (on) {
        const { error } = await supabase.from('exercise_favorites').upsert({ exercise_slug: slug }, { ignoreDuplicates: true });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('exercise_favorites').delete().eq('exercise_slug', slug);
        if (error) throw error;
      }
    },
    onMutate: async ({ slug, on }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<string[]>(key);
      qc.setQueryData<string[]>(key, (list) => toggleSlug(list ?? [], slug, on));
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const list = query.data;
  const slugs = useMemo(() => list ?? [], [list]);
  const set = useMemo(() => new Set(slugs), [slugs]);

  return {
    slugs,
    isFavorite: (slug: string) => set.has(slug),
    toggle: (slug: string) => mutation.mutate({ slug, on: !set.has(slug) }),
    isLoading: query.isLoading,
    error: mutation.error,
  };
}
