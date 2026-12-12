import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { coachKeys, useCoachSettings, type CoachSettings } from '@/features/coach/api';
import { useAuth } from '@/lib/auth';
import { kv } from '@/lib/storage';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * FR-7 "Cộng calo ngày vận động nhiều" (default on): `coach_settings.activity_bonus_enabled`
 * (migration 20261214010000). A copy on the device keeps the last value for offline starts and
 * for preview mode without an account; the server value wins once loaded. A server that does not
 * have the column yet reads as "on" (the default).
 */
const mirrorKey = (uid: string) => `aurafit.energy.bonus.${uid}`;

function readMirror(uid: string): boolean | null {
  const raw = kv.getString(mirrorKey(uid));
  return raw === '1' ? true : raw === '0' ? false : null;
}

/** `activity_bonus_enabled` of a settings row; missing (column not migrated yet) → null. */
function serverValue(row: CoachSettings | null | undefined): boolean | null {
  const v = (row as { activity_bonus_enabled?: unknown } | null | undefined)?.activity_bonus_enabled;
  return typeof v === 'boolean' ? v : null;
}

export function useActivityBonusSetting(): { enabled: boolean; isLoading: boolean; setEnabled(v: boolean): Promise<void> } {
  const qc = useQueryClient();
  const { user } = useAuth();
  const uid = user?.id ?? 'anonymous';
  const settings = useCoachSettings();
  const [local, setLocal] = useState<{ uid: string; value: boolean | null }>(() => ({ uid, value: readMirror(uid) }));
  const mirrored = local.uid === uid ? local.value : readMirror(uid);

  const mutation = useMutation({
    mutationKey: ['coach', 'activityBonus'],
    scope: { id: 'coach-settings' },
    mutationFn: async (value: boolean) => {
      if (!user || !isSupabaseConfigured) return;
      assertSupabase();
      const { error } = await supabase.from('coach_settings').update({ activity_bonus_enabled: value }).eq('user_id', user.id);
      if (error) throw error;
    },
    onMutate: async (value) => {
      const key = coachKeys.settings(uid);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<CoachSettings | null>(key);
      qc.setQueryData<CoachSettings | null>(key, (old) => (old ? { ...old, activity_bonus_enabled: value } : old));
      return { previous };
    },
    onError: (_e, _v, context) => {
      if (context?.previous !== undefined) qc.setQueryData(coachKeys.settings(uid), context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: coachKeys.all }),
  });

  const pending = mutation.isPending ? (mutation.variables ?? null) : null;
  const enabled = pending ?? serverValue(settings.data) ?? mirrored ?? true;

  const setEnabled = async (value: boolean) => {
    const before = mirrored;
    kv.setBoolean(mirrorKey(uid), value);
    setLocal({ uid, value });
    try {
      await mutation.mutateAsync(value);
    } catch (e) {
      if (before === null) kv.remove(mirrorKey(uid));
      else kv.setBoolean(mirrorKey(uid), before);
      setLocal({ uid, value: before });
      throw e;
    }
  };

  return { enabled, isLoading: settings.isLoading, setEnabled };
}
