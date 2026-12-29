// In-app notifications written by Edge Functions (NTF-01). Rows hold kind + params only; the app
// renders the inbox text (i18n, hide-numbers). Push (NTF-03) needs nothing here: a database trigger
// marks a new row 'pending' when the user has a device, and send-push delivers it.
// Kind → topic map must match private.notification_topic (last change: migrations/
// 20261229110000_notes.sql) and apps/mobile/src/features/notifications/kinds.ts.
import type { Json } from '@aurafit/db';
import type { Db } from './supabase.ts';

export type ServerNotificationKind =
  // Reminders: written by send-reminders while the app is closed (the app writes them when open).
  | 'meal_reminder'
  | 'water_reminder'
  | 'weigh_reminder'
  | 'workout_reminder'
  // The time the user gave a note: written by the database (queue_note_reminders), sent by send-push.
  | 'note_reminder'
  // Two days in a row logged below the safety floor (close-day).
  | 'intake_check'
  | 'streak_milestone'
  | 'streak_protected'
  | 'level_up'
  | 'badge_earned'
  | 'aura_tier_up'
  | 'perfect_week'
  | 'boss_spawned'
  | 'boss_defeated'
  // Until 2026-12 only: targets no longer change by themselves (weekly-review proposes).
  | 'target_adjusted'
  | 'tdee_proposed'
  // The weekly meeting is open (weekly-review, Sunday evening).
  | 'weekly_meeting';

const TOPIC: Record<ServerNotificationKind, string> = {
  meal_reminder: 'meal',
  intake_check: 'meal',
  water_reminder: 'water',
  weigh_reminder: 'weigh',
  workout_reminder: 'workout',
  note_reminder: 'notes',
  streak_milestone: 'achievements',
  streak_protected: 'achievements',
  level_up: 'achievements',
  badge_earned: 'achievements',
  aura_tier_up: 'achievements',
  perfect_week: 'achievements',
  boss_spawned: 'boss',
  boss_defeated: 'boss',
  target_adjusted: 'weekly',
  tdee_proposed: 'weekly',
  weekly_meeting: 'weekly',
};

export interface NewNotification {
  kind: ServerNotificationKind;
  params: Record<string, string | number | boolean | null>;
  link: string | null;
  /** Unique per user: the same event never notifies twice (re-runs, backfills). */
  dedupeKey: string;
}

/** Notifications are kept 30 days (Notifications.dc.html: "cũ hơn 30 ngày tự xoá"). */
export const NOTIFICATION_TTL_DAYS = 30;

/**
 * Inserts the user's notifications, skipping muted topics and duplicates. Best effort: a failure
 * here must never undo the work of the caller, so errors are logged and swallowed.
 */
export async function insertNotifications(admin: Db, userId: string, items: NewNotification[]): Promise<number> {
  if (items.length === 0) return 0;
  try {
    const { data: prefs, error: pErr } = await admin
      .from('notification_preferences').select('muted_topics').eq('user_id', userId).maybeSingle();
    if (pErr) throw pErr;
    const muted = new Set(prefs?.muted_topics ?? []);
    const rows = items
      .filter((n) => !muted.has(TOPIC[n.kind]))
      .map((n) => ({
        user_id: userId,
        kind: n.kind,
        params: n.params as Json,
        link: n.link,
        dedupe_key: n.dedupeKey,
      }));
    if (rows.length === 0) return 0;
    const { error } = await admin
      .from('notifications')
      .upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
    if (error) throw error;
    return rows.length;
  } catch (err) {
    console.error('notifications insert failed', userId, err instanceof Error ? err.message : JSON.stringify(err));
    return 0;
  }
}

/** Deletes the user's notifications older than 30 days (best effort). */
export async function pruneNotifications(admin: Db, userId: string, now: Date = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - NOTIFICATION_TTL_DAYS * 86_400_000).toISOString();
  const { error } = await admin.from('notifications').delete().eq('user_id', userId).lt('created_at', cutoff);
  if (error) console.error('notifications prune failed', userId, error.message);
}
