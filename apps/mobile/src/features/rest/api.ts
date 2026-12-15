import { time } from '@aurafit/core';
import type { Tables } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { coachKeys, useCoachSettings, type CoachSettings } from '@/features/coach/api';
import { localToday } from '@/features/coach/lib/clock';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * COA-09 rest mode (`rest_periods`) and COA-10 hide numbers (`coach_settings.hide_numbers /
 * hide_scores`). Rest days are held by close-day (core `closeDay` with `restMode`): streak, Aura,
 * quests, boss and XP stay as they were. The DB refuses backdating (trigger), see the migration
 * 20261216000000_notifications_rest_mode.sql.
 */
export type RestPeriod = Tables<'rest_periods'>;

export const REST_REASONS = ['sick', 'travel', 'busy', 'period', 'other'] as const;
export type RestReason = (typeof REST_REASONS)[number];

/** RestMode.dc.html: 1–14 days (also a DB check). */
export const REST_MIN_DAYS = 1;
export const REST_MAX_DAYS = 14;

export const restKeys = {
  all: ['rest'] as const,
  periods: (uid: string, from: string) => ['rest', 'periods', uid, from] as const,
};

/** Inclusive number of days of a period. */
export function restLength(p: Pick<RestPeriod, 'start_date' | 'end_date'>): number {
  return time.diffDays(p.start_date, p.end_date) + 1;
}

/** Periods that end yesterday or later (current / upcoming), oldest first. */
export function useRestPeriods() {
  const { user } = useAuth();
  const from = time.addDays(localToday(), -1);
  return useQuery({
    queryKey: restKeys.periods(user?.id ?? 'anonymous', from),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<RestPeriod[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('rest_periods')
        .select('*')
        .eq('user_id', user!.id)
        .gte('end_date', from)
        .order('start_date', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** The rest period covering today, or null. `isLoading` while unknown. */
export function useActiveRest(): { period: RestPeriod | null; isLoading: boolean } {
  const q = useRestPeriods();
  const today = localToday();
  const period = (q.data ?? []).find((p) => p.start_date <= today && p.end_date >= today) ?? null;
  return { period, isLoading: q.isLoading };
}

function useInvalidateRest() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: restKeys.all });
}

export function useStartRest() {
  const { user } = useAuth();
  const invalidate = useInvalidateRest();
  return useMutation({
    mutationFn: async ({ days, reason }: { days: number; reason: RestReason | null }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const start = localToday();
      const n = Math.min(REST_MAX_DAYS, Math.max(REST_MIN_DAYS, Math.round(days)));
      const { error } = await supabase.from('rest_periods').insert({
        user_id: user.id,
        start_date: start,
        end_date: time.addDays(start, n - 1),
        reason,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** "Thêm 1 ngày": moves the end one day later (max 14 days in all). */
export function useExtendRest() {
  const invalidate = useInvalidateRest();
  return useMutation({
    mutationFn: async (period: RestPeriod) => {
      assertSupabase();
      if (restLength(period) >= REST_MAX_DAYS) return;
      const { error } = await supabase
        .from('rest_periods')
        .update({ end_date: time.addDays(period.end_date, 1) })
        .eq('id', period.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/**
 * "Kết thúc sớm": today counts as a normal day again. A period that started today is removed;
 * an older one now ends yesterday (past rest days stay rest days).
 */
export function useEndRest() {
  const qc = useQueryClient();
  const invalidate = useInvalidateRest();
  return useMutation({
    mutationFn: async (period: RestPeriod) => {
      assertSupabase();
      const today = localToday();
      const removed = period.start_date >= today;
      const res = removed
        ? await supabase.from('rest_periods').delete().eq('id', period.id)
        : await supabase.from('rest_periods').update({ end_date: time.addDays(today, -1) }).eq('id', period.id);
      if (res.error) throw res.error;
      return { removed, endDate: time.addDays(today, -1) };
    },
    // Show the result at once (the screen otherwise keeps "Đang nghỉ" until the refetch lands), then refetch.
    onSuccess: ({ removed, endDate }, period) => {
      qc.setQueriesData<RestPeriod[]>({ queryKey: restKeys.all }, (old) =>
        Array.isArray(old)
          ? removed
            ? old.filter((p) => p.id !== period.id)
            : old.map((p) => (p.id === period.id ? { ...p, end_date: endDate } : p))
          : old,
      );
      void invalidate();
    },
  });
}

// ---------------------------------------------------------------------------------------------
// COA-10 hide numbers

export type HideNumbers = {
  /** Hide kcal, macro grams and body weight (show quality labels instead). */
  hideNumbers: boolean;
  /** Hide streak count, day points and Aura score. */
  hideScores: boolean;
  isLoading: boolean;
};

/**
 * COA-10 for any screen: `const { hideNumbers, hideScores } = useHideNumbers();`. Both are false
 * while loading or signed out, so screens never flash hidden → shown for normal users.
 */
export function useHideNumbers(): HideNumbers {
  const settings = useCoachSettings();
  return {
    hideNumbers: settings.data?.hide_numbers === true,
    hideScores: settings.data?.hide_scores === true,
    isLoading: settings.isLoading,
  };
}

export function useUpdateHideNumbers() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = coachKeys.settings(user?.id ?? 'anonymous');
  return useMutation({
    scope: { id: 'coach-settings' },
    mutationFn: async (patch: { hide_numbers?: boolean; hide_scores?: boolean }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { error } = await supabase.from('coach_settings').update(patch).eq('user_id', user.id);
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CoachSettings | null>(key);
      if (prev) qc.setQueryData<CoachSettings>(key, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: coachKeys.all }),
  });
}
