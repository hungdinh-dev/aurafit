import { health, time } from '@aurafit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { localToday } from '@/features/coach/lib/clock';
import { useWeighIns } from '@/features/health/api';
import { useMeasureSamples } from '@/features/health/tracking';
import { setWindowFor, useTrainingSets } from '@/features/workout/api';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { rowOf, scanFromRow, type BodyForm, type BodyScan, type FormReading } from './model';
import type { BodyContext } from './view';

/** Body-composition reports (`body_scans`, owner only). */
export const bodyKeys = {
  all: ['body'] as const,
  scans: (uid: string) => ['body', 'scans', uid] as const,
  weightLink: (uid: string, id: string) => ['body', 'weight-link', uid, id] as const,
};

/** Every report, oldest first. */
export function useBodyScans() {
  const { user } = useAuth();
  return useQuery({
    queryKey: bodyKeys.scans(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<BodyScan[]> => {
      assertSupabase();
      const { data, error } = await supabase.from('body_scans').select('*').eq('user_id', user!.id).order('measured_at');
      if (error) throw error;
      return data.map(scanFromRow);
    },
  });
}

/** What the reports are read against: weigh-ins, waist and strength since shortly before the first one. */
export function useBodyContext(scans: readonly BodyScan[]): BodyContext {
  const today = localToday();
  const first = scans[0]?.date ?? today;
  const from = time.addDays(first, -35);
  const weighIns = useWeighIns(time.diffDays(from, today) + 1);
  const waist = useMeasureSamples('waist', from);
  // Strength needs two reports; the shared windows keep this on a cached query.
  const { sets } = useTrainingSets(scans.length > 1 ? setWindowFor(time.diffDays(from, today)) : 8);
  return {
    weighIns: weighIns.data ?? [],
    waist: (waist.data ?? []).map((w) => ({ date: w.local_date, cm: w.value })),
    sets: scans.length > 1 ? sets : [],
  };
}

/** The weigh-in a report wrote into the weight trend carries this `source_id`. */
const weightSourceId = (scanId: string) => `body_scan:${scanId}`;

/** Did this report write its weight into the weight trend (plan BR-6)? */
export function useWeightLink(scanId: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: bodyKeys.weightLink(user?.id ?? 'anonymous', scanId ?? ''),
    enabled: !!user && !!scanId && isSupabaseConfigured,
    queryFn: async (): Promise<boolean> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('id')
        .eq('user_id', user!.id)
        .eq('source_id', weightSourceId(scanId!))
        .limit(1);
      if (error) throw error;
      return data.length > 0;
    },
  });
}

/** `duplicate_sheet`: this device already has a report at that minute. */
export class DuplicateSheetError extends Error {
  constructor() {
    super('duplicate_sheet');
  }
}

export interface SaveScanInput {
  /** Set when editing. */
  id: string | null;
  form: BodyForm;
  reading: FormReading;
  linkWeight: boolean;
}

/**
 * Saves a report, then makes its weigh-in match the switch. The eating plan is never touched.
 * A weigh-in that fails does not undo the report: `weightFailed` says so, and editing retries it.
 */
export function useSaveBodyScan() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ id, form, reading, linkWeight }: SaveScanInput): Promise<{ id: string; weightFailed: boolean }> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const row = { ...rowOf(form, reading, deviceTimeZone()), user_id: user.id };
      const { data, error } = id
        ? await supabase.from('body_scans').update(row).eq('id', id).select('id').single()
        : await supabase.from('body_scans').insert(row).select('id').single();
      if (error) throw error.code === '23505' ? new DuplicateSheetError() : error;

      const sourceId = weightSourceId(data.id);
      let weightFailed = false;
      if (linkWeight) {
        const sample = await supabase.from('health_samples').upsert(
          {
            user_id: user.id,
            type: 'weight',
            unit: 'kg',
            value: Math.round(row.weight_kg * 10) / 10,
            source: 'manual' satisfies health.HealthSource,
            source_id: sourceId,
            start_at: row.measured_at,
            local_date: row.local_date,
            metadata: { origin: 'body_scan' },
          },
          { onConflict: 'user_id,source,source_id' },
        );
        weightFailed = !!sample.error;
      } else if (id) {
        const removed = await supabase.from('health_samples').delete().eq('user_id', user.id).eq('source_id', sourceId);
        weightFailed = !!removed.error;
      }
      return { id: data.id, weightFailed };
    },
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: bodyKeys.all }), qc.invalidateQueries({ queryKey: ['health'] })]),
  });
}

/** Deletes a report and the weigh-in it wrote. */
export function useDeleteBodyScan() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const sample = await supabase.from('health_samples').delete().eq('user_id', user.id).eq('source_id', weightSourceId(id));
      if (sample.error) throw sample.error;
      const { error } = await supabase.from('body_scans').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([qc.invalidateQueries({ queryKey: bodyKeys.all }), qc.invalidateQueries({ queryKey: ['health'] })]),
  });
}

/** Copies a report's body fat into the profile – only after the user agreed (plan BR-4). */
export function useUpdateProfileBodyFat() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (pct: number) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { error } = await supabase.from('profiles').update({ body_fat_pct: pct }).eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}
