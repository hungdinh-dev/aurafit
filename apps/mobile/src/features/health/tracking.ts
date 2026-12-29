import { health, nutrition, time } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { localToday } from '@/features/coach/lib/clock';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { queryKeys } from '@/lib/queryClient';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { healthKeys } from './api';

/**
 * Health tracking v2: supplements (+ dose logs), blood pressure, waist, blood tests, mood check-ins,
 * and the food extras of a date range. Keys start with 'health' so every health mutation
 * (`healthKeys.all`) refreshes them. All rows are owner-only (RLS); friends never see them.
 */
export type SupplementRow = Tables<'supplements'>;
export type SupplementLogRow = Tables<'supplement_logs'>;
export type MeasureType = 'blood_pressure' | 'waist' | 'lab_result' | 'mood' | 'feeling';

export const trackingKeys = {
  supplements: (uid: string) => ['health', 'supplements', uid] as const,
  supplementLogs: (uid: string, from: string, to: string) => ['health', 'supplement-logs', uid, from, to] as const,
  samples: (uid: string, type: MeasureType, from: string) => ['health', 'samples', uid, type, from] as const,
  extras: (uid: string, from: string, to: string) => ['nutrition', 'extras', uid, from, to] as const,
};

const uidOf = (id: string | undefined) => id ?? 'anonymous';

// ---------------------------------------------------------------------------------------------
// Supplements

/** Active supplements (not archived), oldest first. */
export function useSupplements() {
  const { user } = useAuth();
  return useQuery({
    queryKey: trackingKeys.supplements(uidOf(user?.id)),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<SupplementRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('supplements')
        .select('*')
        .eq('user_id', user!.id)
        .is('archived_at', null)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Dose logs with `local_date` in [from, to]. */
export function useSupplementLogs(from: string, to: string = localToday()) {
  const { user } = useAuth();
  return useQuery({
    queryKey: trackingKeys.supplementLogs(uidOf(user?.id), from, to),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<SupplementLogRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('supplement_logs')
        .select('*')
        .eq('user_id', user!.id)
        .gte('local_date', from)
        .lte('local_date', to);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export type SupplementInput = Pick<
  TablesInsert<'supplements'>,
  'name' | 'kind' | 'dose_amount' | 'dose_unit' | 'doses' | 'ingredients' | 'weekdays' | 'stock_count' | 'remind' | 'note'
>;

/** Creates (no id) or updates a supplement. Setting a stock count restarts the count from now. */
export function useSaveSupplement() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ id, input, stockChanged }: { id?: string | null; input: SupplementInput; stockChanged: boolean }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const stock = stockChanged ? { stock_set_at: input.stock_count != null ? new Date().toISOString() : null } : {};
      if (id) {
        const { error } = await supabase
          .from('supplements')
          .update({ ...input, ...stock })
          .eq('id', id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await supabase
        .from('supplements')
        .insert({ ...input, ...stock, user_id: user.id })
        .select('id')
        .single();
      if (error) throw error;
      return data.id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: healthKeys.all }),
  });
}

/** Stops a supplement: kept (with its history) but no longer scheduled from today. */
export function useArchiveSupplement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertSupabase();
      const { error } = await supabase.from('supplements').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: healthKeys.all }),
  });
}

/**
 * Ticks a dose of `date` as taken / skipped, or clears it (`status` null), with an optimistic
 * update of the logs list the Today checklist reads.
 */
export function useLogDose(from: string, to: string = localToday()) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = trackingKeys.supplementLogs(uidOf(user?.id), from, to);
  return useMutation({
    mutationFn: async (input: { supplementId: string; date: string; doseKey: string; status: 'taken' | 'skipped' | null }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      if (input.status == null) {
        const { error } = await supabase
          .from('supplement_logs')
          .delete()
          .eq('supplement_id', input.supplementId)
          .eq('local_date', input.date)
          .eq('dose_key', input.doseKey);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('supplement_logs').upsert(
        {
          user_id: user.id,
          supplement_id: input.supplementId,
          local_date: input.date,
          dose_key: input.doseKey,
          status: input.status,
          taken_at: new Date().toISOString(),
        },
        { onConflict: 'supplement_id,local_date,dose_key' },
      );
      if (error) throw error;
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<SupplementLogRow[]>(key);
      const rest = (previous ?? []).filter(
        (l) => !(l.supplement_id === input.supplementId && l.local_date === input.date && l.dose_key === input.doseKey),
      );
      const next: SupplementLogRow[] =
        input.status == null
          ? rest
          : [
              ...rest,
              {
                id: `optimistic-${input.supplementId}-${input.doseKey}`,
                user_id: user?.id ?? '',
                supplement_id: input.supplementId,
                local_date: input.date,
                dose_key: input.doseKey,
                status: input.status,
                taken_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
              },
            ];
      qc.setQueryData(key, next);
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: ['health', 'supplement-logs'] }),
  });
}

/** Supplements' `created_at` / `archived_at` → the device's local date (schedule start / end). */
export function supplementDateOf(iso: string): string {
  return time.localDate(iso, deviceTimeZone());
}

// ---------------------------------------------------------------------------------------------
// Measures (blood pressure, waist, blood tests, mood) – `health_samples`

export type MeasureSample = Pick<Tables<'health_samples'>, 'id' | 'local_date' | 'start_at' | 'value' | 'unit' | 'metadata'>;

/** Samples of one type since `from`, newest first. */
export function useMeasureSamples(type: MeasureType, from: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: trackingKeys.samples(uidOf(user?.id), type, from),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<MeasureSample[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('id, local_date, start_at, value, unit, metadata')
        .eq('user_id', user!.id)
        .eq('type', type)
        .gte('local_date', from)
        .order('start_at', { ascending: false })
        .limit(400);
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, value: Number(r.value) }));
    },
  });
}

export function useAddMeasure() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      type: MeasureType;
      unit: health.HealthUnit;
      value: number;
      metadata: Record<string, string | number>;
      /** Day of the reading (lab results are often entered later); defaults to now. */
      localDate?: string;
    }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const today = localToday();
      const day = input.localDate ?? today;
      // A past day is stored at noon of that day (the exact hour is unknown).
      const startAt = day === today ? new Date() : new Date(`${day}T12:00:00`);
      const { error } = await supabase.from('health_samples').insert({
        user_id: user.id,
        type: input.type,
        unit: input.unit,
        value: input.value,
        source: 'manual',
        start_at: startAt.toISOString(),
        local_date: day,
        metadata: input.metadata,
      });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: healthKeys.all }),
  });
}

export function useDeleteMeasure() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertSupabase();
      const { error } = await supabase.from('health_samples').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: healthKeys.all }),
  });
}

// ---------------------------------------------------------------------------------------------
// Food extras over a range + personal cholesterol limit

export type ExtrasItem = nutrition.ExtraNutrients & {
  name: string;
  local_date: string;
  eaten_at: string;
  kcal: number;
};

/** Every logged item in [from, to] with its extras and when it was eaten. */
export function useExtrasItems(from: string, to: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: trackingKeys.extras(uidOf(user?.id), from, to),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<ExtrasItem[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select('local_date, eaten_at, meal_items(*)')
        .eq('user_id', user!.id)
        .gte('local_date', from)
        .lte('local_date', to)
        .order('eaten_at', { ascending: true });
      if (error) throw error;
      const out: ExtrasItem[] = [];
      for (const m of data ?? []) {
        for (const i of (m.meal_items ?? []) as Tables<'meal_items'>[]) {
          out.push({
            name: i.name,
            local_date: m.local_date,
            eaten_at: m.eaten_at,
            kcal: i.kcal,
            sat_fat_g: i.sat_fat_g ?? null,
            cholesterol_mg: i.cholesterol_mg ?? null,
            caffeine_mg: i.caffeine_mg ?? null,
            alcohol_g: i.alcohol_g ?? null,
          });
        }
      }
      return out;
    },
  });
}

/** `profiles.cholesterol_limit_mg` (null = none). */
export function useSetCholesterolLimit() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (limitMg: number | null) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { error } = await supabase.from('profiles').update({ cholesterol_limit_mg: limitMg }).eq('user_id', user.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.profile(uidOf(user?.id)) }),
  });
}
