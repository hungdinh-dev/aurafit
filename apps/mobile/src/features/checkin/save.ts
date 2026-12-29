/**
 * Saves the morning check-in: only the parts the user confirmed, one row per part and day, in the same
 * columns as the weight, sleep and measure forms (`health/api`, `health/tracking`). Tested in
 * `__tests__/save.test.ts`.
 */
import { time } from '@aurafit/core';
import type { TablesInsert } from '@aurafit/db';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { healthKeys } from '@/features/health/api';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, supabase } from '@/lib/supabase';

import { round1, sleepMinutes } from './defaults';
import type { CheckinEntry, CheckinPart } from './form';

/** `values` go into the row of today when there is one; a new row gets `added` as well. */
export interface RowPlan {
  part: CheckinPart;
  type: 'weight' | 'sleep_session' | 'feeling';
  values: { value: number; start_at: string; end_at: string | null };
  added: Pick<TablesInsert<'health_samples'>, 'unit' | 'metadata'>;
}

/** Sleep belongs to the day of waking up, `at.day`. */
export function savePlan(entry: CheckinEntry, at: { day: string; now: Date; timeZone: string }): RowPlan[] {
  const now = at.now.toISOString();
  const rows: RowPlan[] = [];
  if (entry.weightKg !== undefined) {
    rows.push({
      part: 'weight',
      type: 'weight',
      values: { value: round1(entry.weightKg), start_at: now, end_at: null },
      added: { unit: 'kg', metadata: {} },
    });
  }
  if (entry.sleep) {
    const min = sleepMinutes(entry.sleep);
    const wakeAt = time.zonedTimeToUtc(at.day, time.formatTimeOfDay(entry.sleep.wakeMin), at.timeZone);
    rows.push({
      part: 'sleep',
      type: 'sleep_session',
      values: { value: min, start_at: new Date(wakeAt.getTime() - min * 60_000).toISOString(), end_at: wakeAt.toISOString() },
      // The check-in does not ask how well: an answer given in the sleep form stays with its row.
      added: { unit: 'min', metadata: { quality: null } },
    });
  }
  if (entry.feeling !== undefined) {
    rows.push({
      part: 'feeling',
      type: 'feeling',
      values: { value: entry.feeling, start_at: now, end_at: null },
      added: { unit: 'score', metadata: {} },
    });
  }
  return rows;
}

/** Changes today's own entry, else adds one. Repeating it is safe: the second time finds the first row. */
async function writeRow(userId: string, day: string, row: RowPlan): Promise<void> {
  const own = await supabase
    .from('health_samples')
    .select('id')
    .eq('user_id', userId)
    .eq('type', row.type)
    .eq('source', 'manual')
    // The weight of a body report belongs to that report.
    .is('source_id', null)
    .eq('local_date', day)
    .order('created_at', { ascending: false })
    .limit(1);
  if (own.error) throw own.error;
  const id = own.data?.[0]?.id;
  const { error } = id
    ? await supabase.from('health_samples').update(row.values).eq('id', id)
    : await supabase
        .from('health_samples')
        .insert({ user_id: userId, type: row.type, source: 'manual', local_date: day, ...row.values, ...row.added });
  if (error) throw error;
}

/** A slow refresh must not hold back the reply: it does not need the new numbers. */
const REFRESH_WAIT_MS = 1500;

function refresh(qc: QueryClient): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, REFRESH_WAIT_MS);
    void qc.invalidateQueries({ queryKey: healthKeys.all }).finally(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export interface SaveResult {
  saved: CheckinPart[];
  failed: CheckinPart[];
}

/**
 * One part failing does not undo the others: the answer says which are saved. `now` is the moment of
 * the tap: without a network the save waits, and may go out on another day.
 */
export function useSaveCheckin() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    meta: { sync: 'weight' },
    mutationFn: async ({ day, now, entry }: { day: string; now: Date; entry: CheckinEntry }): Promise<SaveResult> => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const rows = savePlan(entry, { day, now, timeZone: deviceTimeZone() });
      const results = await Promise.allSettled(rows.map((row) => writeRow(user.id, day, row)));
      const parts = (status: 'fulfilled' | 'rejected') => rows.flatMap((row, i) => (results[i]?.status === status ? [row.part] : []));
      const saved = parts('fulfilled');
      if (saved.length > 0) await refresh(qc);
      return { saved, failed: parts('rejected') };
    },
  });
}
