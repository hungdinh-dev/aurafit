// POST /functions/v1/send-push
//
// 1. Service caller (pg_cron every minute, see migrations/20261219000000_web_push.sql; Bearer Vault
//    cron_secret, CRON_SECRET or the service role key) – first turns the note reminders that are due
//    into inbox notifications (queue_note_reminders), then delivers what is waiting:
//    • Inbox notifications with push_state = 'pending' (NTF-03). Per user: nothing in quiet hours
//      (the rows wait and go out as ONE digest when the quiet hours end, NTF-02), nothing that got
//      too old (12 h, reminders 3 h → 'skipped'). A row is claimed ('sent') before it is sent, so
//      two overlapping runs never push it twice; it goes back to 'pending' only when every device
//      failed with a retryable error.
//    • Of these, the kinds with an exact time the user set (note_reminder): each one is its own push,
//      in quiet hours too, and never part of a digest.
//    • Timers in scheduled_pushes (WRK-22 rest, TSK-02 focus, WRK-46 workout still running) that
//      fire within the next minute: the function waits until the exact moment (after answering the
//      cron call), deletes the row as its claim and pushes. A timer the app cancelled or moved
//      meanwhile is left alone. 'workout_idle' is not sent in quiet hours: it is dropped.
// 2. User JWT with { "test": true, "endpoint"?: "<this device>" } – "Gửi thử" in the notification
//    settings: one test push to the caller's own device(s).
//
// The text is written here (packages/core/src/notifications/pushText.ts), in the user's language,
// without health numbers. Payload: Declarative Web Push JSON (iOS 18.4+ shows it without running
// the service worker; everything else shows it from public/sw.js).
//
// Body (all optional): { test?: boolean, endpoint?: string, now?: ISO timestamp, limit?: number }
import { z } from 'zod';
import { notifications, time } from '@aurafit/core';
import { HttpError, json, readJson, serve } from '../_shared/http.ts';
import { chunk, inBackground, loadSubscriptions, loadVapid, sendToDevices, type PushSubscriptionRow, type SendResult } from '../_shared/push.ts';
import { createAdminClient, type Db, requireServiceCaller, requireUser } from '../_shared/supabase.ts';
import { minutesOfDay } from '../_shared/time.ts';
import type { VapidKeys } from '../../../packages/core/src/webpush/index.ts';

const BodySchema = z.object({
  test: z.boolean().optional().default(false),
  endpoint: z.string().max(2000).optional(),
  now: z.string().datetime({ offset: true }).optional(),
  limit: z.number().int().min(1).max(2000).optional().default(500),
});

const INBOX_ROUTE = '/notifications';
/** Timers are loaded this far ahead; the function sleeps until each one fires. */
const TIMER_HORIZON_MS = 60_000;
/** A timer that should have fired this long ago is dropped, not delivered late. */
const TIMER_STALE_MS = 10 * 60_000;
const TIMER_LINK: Record<notifications.TimerPushKind, string> = { rest_done: '/today', focus_done: '/tasks/focus', workout_idle: '/train' };
/** "Rest is over" two minutes late is worse than no push at all; a forgotten workout can wait longer. */
const TIMER_TTL_SEC: Record<notifications.TimerPushKind, number> = { rest_done: 120, focus_done: 120, workout_idle: 30 * 60 };
const USER_CONCURRENCY = 4;

type PendingRow = { id: string; user_id: string; kind: string; params: unknown; link: string | null; created_at: string };
type UserContext = { locale: notifications.PushLocale; timezone: string; quietStartMin: number; quietEndMin: number; hideScores: boolean };

const DEFAULT_CONTEXT: UserContext = {
  locale: 'vi',
  timezone: time.DEFAULT_TIME_ZONE,
  quietStartMin: 22 * 60 + 30,
  quietEndMin: 6 * 60 + 30,
  hideScores: false,
};

async function loadContexts(admin: Db, userIds: readonly string[]): Promise<Map<string, UserContext>> {
  const out = new Map<string, UserContext>();
  for (const ids of chunk(userIds)) {
    const [profiles, settings] = await Promise.all([
      admin.from('profiles').select('user_id, locale, timezone').in('user_id', ids),
      admin.from('coach_settings').select('user_id, quiet_start, quiet_end, hide_scores').in('user_id', ids),
    ]);
    if (profiles.error) throw profiles.error;
    if (settings.error) throw settings.error;
    for (const p of profiles.data ?? []) {
      out.set(p.user_id, {
        ...DEFAULT_CONTEXT,
        locale: notifications.pushLocale(p.locale),
        timezone: time.isValidTimeZone(p.timezone) ? p.timezone : time.DEFAULT_TIME_ZONE,
      });
    }
    for (const s of settings.data ?? []) {
      const ctx = out.get(s.user_id) ?? { ...DEFAULT_CONTEXT };
      ctx.quietStartMin = minutesOfDay(s.quiet_start);
      ctx.quietEndMin = minutesOfDay(s.quiet_end);
      ctx.hideScores = s.hide_scores;
      out.set(s.user_id, ctx);
    }
  }
  return out;
}

async function setPushState(admin: Db, ids: readonly string[], state: 'pending' | 'skipped'): Promise<void> {
  for (const part of chunk(ids)) {
    const { error } = await admin.from('notifications').update({ push_state: state, pushed_at: null }).in('id', part);
    if (error) console.error('push_state update failed', state, error.message);
  }
}

const paramsOf = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function maxAgeMs(kind: string): number {
  return notifications.isReminderKind(kind) || notifications.isExactTimeKind(kind) ? notifications.REMINDER_PUSH_MAX_AGE_MS : notifications.PUSH_MAX_AGE_MS;
}

/** What may be logged about an error. Its `details` can quote a whole row, and with it a private note. */
function reasonOf(err: unknown): string {
  const { code, message } = (err ?? {}) as { code?: unknown; message?: unknown };
  return [code, message].filter(Boolean).join(' ') || 'unknown error';
}

/** Turns the note reminders that are due into inbox rows, so that this run already pushes them. */
async function queueNoteReminders(admin: Db): Promise<number> {
  const { data, error } = await admin.rpc('queue_note_reminders');
  if (!error) return data;
  // PGRST202: this function was deployed before its migration (20261229110000_notes.sql).
  if (error.code !== 'PGRST202') console.error('note reminders not queued', reasonOf(error));
  return 0;
}

type InboxSummary = { pending: number; expired: number; no_device: number; held_quiet: number; pushed: number; users: number; retry: number; failed: number };

/** One push for these rows of one user. True when a device got it. */
async function pushUserInbox(
  admin: Db,
  vapid: VapidKeys,
  userId: string,
  rows: PendingRow[],
  subs: PushSubscriptionRow[],
  ctx: UserContext,
  now: Date,
  summary: InboxSummary,
): Promise<boolean> {
  // Claim first: only rows this run turned from 'pending' to 'sent' are pushed.
  const { data: claimed, error } = await admin
    .from('notifications')
    .update({ push_state: 'sent', pushed_at: now.toISOString() })
    .in('id', rows.map((r) => r.id))
    .eq('push_state', 'pending')
    .select('id');
  if (error) throw error;
  const mine = new Set((claimed ?? []).map((r) => r.id));
  // Newest first: the headline of a digest is the latest news.
  const batch = rows.filter((r) => mine.has(r.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const head = batch[0];
  if (!head || !notifications.isNotificationKind(head.kind)) {
    // Kinds this build does not know stay in the inbox only.
    if (batch.length > 0) await setPushState(admin, batch.map((r) => r.id), 'skipped');
    return false;
  }

  const first = notifications.pushText(head.kind, paramsOf(head.params), { locale: ctx.locale, hideScores: ctx.hideScores });
  const single = batch.length === 1;
  const { count } = await admin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null);
  const oldest = Math.min(...batch.map((r) => Date.parse(r.created_at)));
  const ttlMs = Math.max(60_000, Math.min(...batch.map((r) => maxAgeMs(r.kind))) - (now.getTime() - oldest));

  const result: SendResult = await sendToDevices(admin, vapid, subs, {
    text: notifications.digestPushText(first, batch.length - 1, ctx.locale),
    link: single ? (head.link ?? INBOX_ROUTE) : INBOX_ROUTE,
    locale: ctx.locale,
    tag: single ? `n-${head.id}` : 'inbox',
    badge: count ?? batch.length,
    ttlSec: Math.round(ttlMs / 1000),
    // A phone that saves power holds back a push of normal urgency.
    urgency: notifications.isExactTimeKind(head.kind) ? 'high' : undefined,
  });

  const ids = batch.map((r) => r.id);
  if (result.sent > 0) {
    summary.pushed += batch.length;
  } else if (result.retry > 0) {
    summary.retry += batch.length;
    await setPushState(admin, ids, 'pending'); // push service down / network: next run tries again
  } else {
    summary.failed += batch.length;
    await setPushState(admin, ids, 'skipped'); // every device is gone or refuses us
  }
  return result.sent > 0;
}

async function sendInbox(admin: Db, vapid: VapidKeys, now: Date, limit: number): Promise<InboxSummary> {
  const summary: InboxSummary = { pending: 0, expired: 0, no_device: 0, held_quiet: 0, pushed: 0, users: 0, retry: 0, failed: 0 };
  const { data, error } = await admin
    .from('notifications')
    .select('id, user_id, kind, params, link, created_at')
    .eq('push_state', 'pending')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  const pending: PendingRow[] = data ?? [];
  summary.pending = pending.length;
  if (pending.length === 0) return summary;

  const expired = pending.filter((r) => now.getTime() - Date.parse(r.created_at) > maxAgeMs(r.kind));
  summary.expired = expired.length;
  const expiredIds = new Set(expired.map((r) => r.id));
  const live = pending.filter((r) => !expiredIds.has(r.id));

  const byUser = new Map<string, PendingRow[]>();
  for (const row of live) {
    const list = byUser.get(row.user_id) ?? [];
    list.push(row);
    byUser.set(row.user_id, list);
  }
  const userIds = [...byUser.keys()];
  const [subsByUser, contexts] = await Promise.all([loadSubscriptions(admin, userIds), loadContexts(admin, userIds)]);

  const skip = [...expiredIds];
  /** Per user: the pushes to send, one after the other. */
  const queue: Array<[string, PendingRow[][]]> = [];
  for (const [userId, rows] of byUser) {
    const subs = subsByUser.get(userId) ?? [];
    if (subs.length === 0) {
      summary.no_device += rows.length;
      skip.push(...rows.map((r) => r.id));
      continue;
    }
    const ctx = contexts.get(userId) ?? DEFAULT_CONTEXT;
    const pushes = rows.filter((r) => notifications.isExactTimeKind(r.kind)).map((r) => [r]);
    const others = rows.filter((r) => !notifications.isExactTimeKind(r.kind));
    if (notifications.inQuietHours(time.localMinutesOfDay(now, ctx.timezone), ctx.quietStartMin, ctx.quietEndMin)) {
      summary.held_quiet += others.length;
    } else if (others.length > 0) {
      pushes.push(others);
    }
    if (pushes.length > 0) queue.push([userId, pushes]);
  }
  if (skip.length > 0) await setPushState(admin, skip, 'skipped');

  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [userId, pushes] = next;
      let reached = false;
      for (const rows of pushes) {
        try {
          const sent = await pushUserInbox(admin, vapid, userId, rows, subsByUser.get(userId) ?? [], contexts.get(userId) ?? DEFAULT_CONTEXT, now, summary);
          reached ||= sent;
        } catch (err) {
          summary.failed += rows.length;
          console.error('send-push inbox failed', userId, reasonOf(err));
        }
      }
      if (reached) summary.users += 1;
    }
  };
  await Promise.all(Array.from({ length: USER_CONCURRENCY }, worker));
  return summary;
}

// ---------------------------------------------------------------------------------------------
// Timers
// ---------------------------------------------------------------------------------------------

type TimerRow = { id: string; user_id: string; kind: string; fire_at: string; link: string | null; params: unknown };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/**
 * Waits for one timer and pushes it. `clockSkewMs` maps the run's logical `now` (tests may pass
 * one) to the real clock. Deleting the row is the claim: if the app cancelled the timer, or moved
 * it (± 15 s on a rest), the delete matches nothing and the moved timer is followed while it still
 * fires before `deadlineMs`.
 */
async function fireTimer(admin: Db, vapid: VapidKeys, first: TimerRow, deadlineMs: number, clockSkewMs: number): Promise<'sent' | 'cancelled' | 'no_device' | 'quiet' | 'failed'> {
  let row = first;
  let claimed = false;
  // A timer can be moved a few times within one minute (± 15 s taps); give up after that.
  for (let attempt = 0; attempt < 6 && !claimed; attempt++) {
    await sleep(Date.parse(row.fire_at) - (Date.now() + clockSkewMs));
    const { data: deleted, error } = await admin.from('scheduled_pushes').delete().eq('id', row.id).eq('fire_at', row.fire_at).select('id');
    if (error) throw error;
    if ((deleted ?? []).length > 0) {
      claimed = true;
      break;
    }
    const { data: moved, error: movedError } = await admin
      .from('scheduled_pushes').select('id, user_id, kind, fire_at, link, params').eq('id', row.id).maybeSingle();
    if (movedError) throw movedError;
    if (!moved || Date.parse(moved.fire_at) > deadlineMs) return 'cancelled'; // gone, or a later run's job
    row = moved;
  }
  if (!claimed) return 'cancelled';
  if (!notifications.isTimerPushKind(row.kind)) return 'failed';
  const subs = (await loadSubscriptions(admin, [row.user_id])).get(row.user_id) ?? [];
  if (subs.length === 0) return 'no_device';
  let locale: notifications.PushLocale;
  if (notifications.timerWaitsForQuietHours(row.kind)) {
    const ctx = (await loadContexts(admin, [row.user_id])).get(row.user_id) ?? DEFAULT_CONTEXT;
    const minutes = time.localMinutesOfDay(new Date(Date.now() + clockSkewMs), ctx.timezone);
    // The row is claimed already: it is dropped, not delivered in the morning.
    if (notifications.inQuietHours(minutes, ctx.quietStartMin, ctx.quietEndMin)) return 'quiet';
    locale = ctx.locale;
  } else {
    const { data: profile } = await admin.from('profiles').select('locale').eq('user_id', row.user_id).maybeSingle();
    locale = notifications.pushLocale(profile?.locale);
  }
  const result = await sendToDevices(admin, vapid, subs, {
    text: notifications.timerPushText(row.kind, locale, paramsOf(row.params)),
    link: row.link ?? TIMER_LINK[row.kind],
    locale,
    tag: row.kind,
    topic: row.kind,
    ttlSec: TIMER_TTL_SEC[row.kind],
    urgency: 'high',
  });
  return result.sent > 0 ? 'sent' : 'failed';
}

async function startTimers(admin: Db, vapid: VapidKeys, now: Date): Promise<{ loaded: number; stale: number; work: Promise<unknown> }> {
  const { data, error } = await admin
    .from('scheduled_pushes')
    .select('id, user_id, kind, fire_at, link, params')
    .lte('fire_at', new Date(now.getTime() + TIMER_HORIZON_MS).toISOString())
    .order('fire_at', { ascending: true })
    .limit(500);
  if (error) throw error;
  const rows: TimerRow[] = data ?? [];
  const stale = rows.filter((r) => now.getTime() - Date.parse(r.fire_at) > TIMER_STALE_MS);
  for (const part of chunk(stale.map((r) => r.id))) {
    const { error: deleteError } = await admin.from('scheduled_pushes').delete().in('id', part);
    if (deleteError) console.error('stale timers not deleted', deleteError.message);
  }
  const staleIds = new Set(stale.map((r) => r.id));
  const due = rows.filter((r) => !staleIds.has(r.id));
  const deadlineMs = now.getTime() + TIMER_HORIZON_MS;
  const clockSkewMs = now.getTime() - Date.now();
  const work = Promise.all(
    due.map((row) =>
      fireTimer(admin, vapid, row, deadlineMs, clockSkewMs).catch((err) => {
        console.error('send-push timer failed', row.id, err instanceof Error ? err.message : JSON.stringify(err));
        return 'failed' as const;
      }),
    ),
  );
  return { loaded: due.length, stale: stale.length, work };
}

// ---------------------------------------------------------------------------------------------
// Test push ("Gửi thử")
// ---------------------------------------------------------------------------------------------

async function sendTest(admin: Db, userId: string, endpoint: string | undefined): Promise<Response> {
  const vapid = await loadVapid();
  if (!vapid) throw new HttpError(503, 'push_not_configured', 'Push is not configured on the server');
  const all = (await loadSubscriptions(admin, [userId])).get(userId) ?? [];
  const subs = endpoint ? all.filter((s) => s.endpoint === endpoint) : all;
  if (subs.length === 0) throw new HttpError(404, 'no_subscription', 'This device is not registered for push');
  const { data: profile } = await admin.from('profiles').select('locale').eq('user_id', userId).maybeSingle();
  const locale = notifications.pushLocale(profile?.locale);
  const result = await sendToDevices(admin, vapid, subs, {
    text: notifications.testPushText(locale),
    link: '/notifications/settings',
    locale,
    tag: 'test',
    topic: 'test',
    ttlSec: 300,
    urgency: 'high',
  });
  return json({ devices: subs.length, ...result });
}

serve(async (req) => {
  const body = await readJson(req, BodySchema);
  const admin = createAdminClient();

  if (body.test) {
    const { user } = await requireUser(req);
    return await sendTest(admin, user.id, body.endpoint);
  }

  await requireServiceCaller(req);
  const now = body.now ? new Date(body.now) : new Date();
  // Before the check of the keys: the inbox gets its row on an environment without push, too.
  const notes = await queueNoteReminders(admin);
  const vapid = await loadVapid();
  if (!vapid) {
    // Push is off on this environment: nothing may wait forever. The inbox itself is unaffected.
    const { data } = await admin.from('notifications').update({ push_state: 'skipped' }).eq('push_state', 'pending').select('id');
    await admin.from('scheduled_pushes').delete().lte('fire_at', now.toISOString());
    return json({ configured: false, notes, skipped: data?.length ?? 0 });
  }

  const timers = await startTimers(admin, vapid, now);
  const inbox = await sendInbox(admin, vapid, now, body.limit);
  // Answer the cron call now; timers that fire later in this minute are pushed in the background.
  await inBackground(timers.work);
  return json({ configured: true, notes, inbox, timers: { loaded: timers.loaded, stale: timers.stale } });
});
