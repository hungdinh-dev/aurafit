import type { TablesInsert } from '@aurafit/db';

import { assertSupabase, supabase } from '@/lib/supabase';

/**
 * Saves daily targets from `row.effective_from` on. An accepted calorie proposal starts the next day
 * (`useCalorieAnswer`): targets saved after it replace it from that day too, or the older numbers
 * would come back overnight.
 */
export async function saveTargets(row: TablesInsert<'nutrition_targets'>): Promise<void> {
  assertSupabase();
  const later = await supabase
    .from('nutrition_targets')
    .select('effective_from')
    .eq('user_id', row.user_id)
    .gt('effective_from', row.effective_from);
  if (later.error) throw later.error;
  const dates = new Set([row.effective_from, ...(later.data ?? []).map((r) => r.effective_from)]);
  const { error } = await supabase.from('nutrition_targets').insert([...dates].map((effective_from) => ({ ...row, effective_from })));
  if (error) throw error;
}
