import { health, time } from '@aurafit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { useMyProfile } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { kv } from '@/lib/storage';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { CardioEntry } from './cardioForm';

/**
 * Cardio sessions and heart rate (`health_samples` types 'cardio_session' / 'resting_hr').
 * Keys start with 'health' so every health mutation (`healthKeys.all`) refreshes them.
 */
export const cardioKeys = {
  sessions: (uid: string, start: string, end: string) => ['health', 'cardio', uid, start, end] as const,
  restingHr: (uid: string, start: string, end: string) => ['health', 'resting-hr', uid, start, end] as const,
  latestWeight: (uid: string) => ['health', 'latest-weight', uid] as const,
};

/** Cardio sessions with `local_date` in [start, end], newest first. */
export function useCardioSessions(start: string, end: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: cardioKeys.sessions(user?.id ?? 'anonymous', start, end),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<health.CardioSession[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('id, local_date, start_at, value, metadata, source')
        .eq('user_id', user!.id)
        .eq('type', 'cardio_session')
        .gte('local_date', start)
        .lte('local_date', end)
        .order('start_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) =>
        health.cardioSessionFromSample({ ...r, source: r.source as health.HealthSource }),
      );
    },
  });
}

/** Resting heart-rate samples with `local_date` in [start, end]. */
export function useRestingHr(start: string, end: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: cardioKeys.restingHr(user?.id ?? 'anonymous', start, end),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<health.HrSampleLike[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('local_date, value, source')
        .eq('user_id', user!.id)
        .eq('type', 'resting_hr')
        .gte('local_date', start)
        .lte('local_date', end)
        .order('start_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => ({ local_date: r.local_date, value: Number(r.value), source: r.source as health.HealthSource }));
    },
  });
}

/** Latest logged body weight (kg) for the kcal estimate, `null` when none. */
export function useLatestWeightKg() {
  const { user } = useAuth();
  return useQuery({
    queryKey: cardioKeys.latestWeight(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<number | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('value')
        .eq('user_id', user!.id)
        .eq('type', 'weight')
        .order('start_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      const kg = data ? Number(data.value) : Number.NaN;
      return Number.isFinite(kg) && kg > 0 ? kg : null;
    },
  });
}

export function useLogCardio() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (entry: CardioEntry) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { error } = await supabase.from('health_samples').insert({
        user_id: user.id,
        type: 'cardio_session',
        unit: 'min',
        value: entry.durationMin,
        source: 'manual',
        start_at: entry.startAt.toISOString(),
        end_at: entry.endAt.toISOString(),
        local_date: entry.date,
        metadata: health.cardioMetadata(entry),
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

export function useDeleteCardio() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { error } = await supabase
        .from('health_samples')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id)
        .eq('type', 'cardio_session');
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

/** Manual resting heart rate for today (bpm). 'resting_hr' is allowed by the original schema. */
export function useLogRestingHr() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (bpm: number) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const now = new Date();
      const { error } = await supabase.from('health_samples').insert({
        user_id: user.id,
        type: 'resting_hr',
        unit: 'bpm',
        value: Math.round(bpm),
        source: 'manual',
        start_at: now.toISOString(),
        local_date: time.localDate(now, deviceTimeZone()),
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

const hrMaxKey = (uid: string) => `aurafit.health.hrmax.${uid}`;

function readOverride(uid: string): number | null {
  const raw = kv.getString(hrMaxKey(uid));
  const n = raw == null ? Number.NaN : Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * HRmax for the zones: the user's own value (kept on this device) or Tanaka from the profile
 * birth date. `setOverride(null)` returns to the estimate.
 */
export function useHrMax(): { hrMax: health.HrMaxResolution; setOverride: (bpm: number | null) => void } {
  const { user } = useAuth();
  const uid = user?.id ?? 'anonymous';
  const profile = useMyProfile();
  const [override, setOverrideState] = useState<{ uid: string; bpm: number | null }>(() => ({ uid, bpm: readOverride(uid) }));
  const current = override.uid === uid ? override.bpm : readOverride(uid);
  const birth = profile.data?.birth_date ?? null;
  const today = localToday();
  const age = birth && time.isValidLocalDate(birth) ? time.ageOn(birth, today) : null;
  const hrMax = health.resolveHrMax({ age, overrideBpm: current });
  const setOverride = (bpm: number | null) => {
    if (bpm == null) kv.remove(hrMaxKey(uid));
    else kv.setString(hrMaxKey(uid), String(Math.round(bpm)));
    setOverrideState({ uid, bpm });
  };
  return { hrMax, setOverride };
}
