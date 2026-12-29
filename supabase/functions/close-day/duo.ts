// Duo streaks (07-friends.md, gamification.md §10): +1 when both friends pass the day
// (a day saved by a shield counts as passed); otherwise reset to 0. Counted once per date.
// COA-09: when either friend was in rest mode that day, the duo streak is held (unchanged). A day
// without food (`incomplete`) holds it as well: it is neither passed nor failed.
import type { Db } from '../_shared/supabase.ts';

function isRestDay(breakdown: unknown): boolean {
  return breakdown !== null && typeof breakdown === 'object' && (breakdown as Record<string, unknown>).rest_day === true;
}

/** Duo streak after a day both friends have closed. Pure. */
export function duoStreakAfter(
  streak: number, days: readonly { result: string; shield_used: boolean; breakdown: unknown }[],
): number {
  if (days.some((d) => isRestDay(d.breakdown) || d.result === 'incomplete')) return streak;
  return days.every((d) => d.result !== 'fail' || d.shield_used) ? streak + 1 : 0;
}

export async function updateDuoStreaks(admin: Db, dates: string[]): Promise<number> {
  let updated = 0;
  for (const date of [...new Set(dates)].sort()) {
    const { data: duos, error } = await admin
      .from('duo_streaks')
      .select('id, user_a, user_b, streak, best_streak, started_at, last_counted_date')
      .eq('status', 'active')
      .or(`last_counted_date.is.null,last_counted_date.lt.${date}`);
    if (error) throw error;

    for (const duo of duos ?? []) {
      if (duo.started_at.slice(0, 10) > date) continue;
      const { data: scores, error: sErr } = await admin
        .from('daily_scores')
        .select('user_id, result, shield_used, breakdown')
        .eq('local_date', date)
        .in('user_id', [duo.user_a, duo.user_b]);
      if (sErr) throw sErr;
      if (!scores || scores.length < 2) continue; // wait until both days are closed

      const streak = duoStreakAfter(duo.streak, scores);
      const { error: uErr } = await admin
        .from('duo_streaks')
        .update({ streak, best_streak: Math.max(duo.best_streak, streak), last_counted_date: date })
        .eq('id', duo.id)
        .or(`last_counted_date.is.null,last_counted_date.lt.${date}`);
      if (uErr) throw uErr;
      updated += 1;
    }
  }
  return updated;
}
