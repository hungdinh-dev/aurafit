/**
 * Training calendar data (WRK-23 / WRK-24): per-date overrides and fixed weekly sports
 * (`training_day_overrides`, `recurring_activities`, migration 20261216010000). Keys start with
 * 'workout' so a finished session (`workoutKeys.all`) refreshes the calendar too.
 */
import { time, type workout } from '@aurafit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';

import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { overrideRows, toOverride, toRecurring, type OverrideDraft } from './model';
import type { PastWorkout } from './timeBlocks';

export const calendarKeys = {
  all: ['workout', 'calendar'] as const,
  overrides: (userId: string, from: string) => ['workout', 'calendar', 'overrides', userId, from] as const,
  recurring: (userId: string) => ['workout', 'calendar', 'recurring', userId] as const,
  past: (userId: string, from: string) => ['workout', 'calendar', 'past', userId, from] as const,
};

/** Overrides with `local_date` ≥ `fromDate` (the program start), oldest first. */
export function useDayOverrides(fromDate: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: calendarKeys.overrides(user?.id ?? 'anonymous', fromDate),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<workout.CalendarOverride[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('training_day_overrides')
        .select('*')
        .gte('local_date', fromDate)
        .order('local_date');
      if (error) throw error;
      return data.map(toOverride);
    },
  });
}

/**
 * Completed workouts with `local_date` ≥ `fromDate` (WRK-37), with the time they really happened and
 * what was trained, so the shared calendar can draw them even when they do not belong to the active program.
 */
export function usePastWorkouts(fromDate: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: calendarKeys.past(user?.id ?? 'anonymous', fromDate),
    enabled: !!user && isSupabaseConfigured,
    // Paging back a week changes the key: keep the blocks on screen until the older ones arrive.
    placeholderData: (prev) => prev,
    queryFn: async (): Promise<PastWorkout[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, started_at, ended_at, planned_sessions(name), set_logs(is_warmup, exercises(slug))')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .gte('local_date', fromDate)
        .order('started_at');
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        localDate: r.local_date,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        plannedName: r.planned_sessions?.name ?? null,
        exerciseSlugs: [...new Set(r.set_logs.flatMap((l) => (l.exercises ? [l.exercises.slug] : [])))],
        sets: r.set_logs.filter((l) => !l.is_warmup).length,
      }));
    },
  });
}

export function useRecurringActivities() {
  const { user } = useAuth();
  return useQuery({
    queryKey: calendarKeys.recurring(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<workout.RecurringActivity[]> => {
      assertSupabase();
      const { data, error } = await supabase.from('recurring_activities').select('*').order('weekday');
      if (error) throw error;
      return data.map(toRecurring);
    },
  });
}

export interface SaveDayChangeInput {
  drafts: OverrideDraft[];
  programId: string | null;
  /** Planned session on each changed date (display only). */
  plannedSessionIds: Record<string, string | null>;
  /** A fixed weekly sport to add (sport + "Lặp lại mỗi thứ …"). */
  recurring?: Omit<workout.RecurringActivity, 'id' | 'endsOn'> | null;
  /** Dates whose existing override is removed first (the new rule / rows replace it). */
  clearDates: string[];
}

/** Saves a day change: replaces the overrides on those dates, optionally adds a weekly sport. */
export function useSaveDayChange() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: SaveDayChangeInput): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      if (input.clearDates.length > 0) {
        const { error } = await supabase.from('training_day_overrides').delete().in('local_date', input.clearDates);
        if (error) throw error;
      }
      if (input.drafts.length > 0) {
        const rows = overrideRows(input.drafts, {
          userId: user.id,
          programId: input.programId,
          plannedSessionIds: input.plannedSessionIds,
          batchId: randomUUID(),
        });
        const { error } = await supabase.from('training_day_overrides').upsert(rows, { onConflict: 'user_id,local_date' });
        if (error) throw error;
      }
      if (input.recurring) {
        const r = input.recurring;
        const { error } = await supabase.from('recurring_activities').insert({
          user_id: user.id,
          weekday: r.weekday,
          sport: r.sport,
          minutes: r.minutes,
          intensity: r.intensity,
          action: r.action,
          starts_on: r.startsOn,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

/** Undo a change: deletes the override (and the rest of its batch). */
export function useUndoDayChange() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (o: Pick<workout.CalendarOverride, 'id' | 'batchId'>): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const q = supabase.from('training_day_overrides').delete();
      const { error } = o.batchId ? await q.eq('batch_id', o.batchId) : await q.eq('id', o.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export type RecurringInput = Omit<workout.RecurringActivity, 'id' | 'endsOn'> & { id: string | null };

export function useSaveRecurring() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (r: RecurringInput): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const row = { weekday: r.weekday, sport: r.sport, minutes: r.minutes, intensity: r.intensity, action: r.action };
      const { error } = r.id
        ? await supabase.from('recurring_activities').update(row).eq('id', r.id)
        : await supabase.from('recurring_activities').insert({ ...row, user_id: user.id, starts_on: r.startsOn });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

/**
 * Stops a weekly sport: ends it yesterday so past weeks keep showing it, or deletes it when it
 * had not started yet.
 */
export function useStopRecurring() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (r: { id: string; startsOn: string; today: string }): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const yesterday = time.addDays(r.today, -1);
      const { error } =
        r.startsOn > yesterday
          ? await supabase.from('recurring_activities').delete().eq('id', r.id)
          : await supabase.from('recurring_activities').update({ ends_on: yesterday }).eq('id', r.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}
