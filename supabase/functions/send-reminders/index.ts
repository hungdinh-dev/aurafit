// POST /functions/v1/send-reminders  (service only: Bearer Vault cron_secret, CRON_SECRET or service role key)
//
// NTF-04 while the app is closed. Called every 15 minutes by pg_cron (see
// migrations/20261219000000_web_push.sql). For every user with a push subscription it applies the
// same rules as the app (`notifications.dueReminders` in @aurafit/core, `unattended: true`):
// lunch not logged by 14:00, water clearly behind the day's pace from 15:00, no weigh-in for
// 3 days in the morning – never in quiet hours or rest mode, within the daily cap, muted topics
// respected. Due reminders are inserted into `notifications` (same dedupe keys as the app, so a
// reminder exists once whoever creates it); send-push delivers them within a minute.
//
// People without a subscription are skipped: their reminders are created by the app when it opens.
//
// Body (all optional): { now?: ISO timestamp, user_id?: uuid, dry_run?: boolean }
import { z } from 'zod';
import { health, notifications, time } from '@aurafit/core';
import { json, readJson, serve } from '../_shared/http.ts';
import { insertNotifications } from '../_shared/notify.ts';
import { chunk } from '../_shared/push.ts';
import { createAdminClient, type Db, requireServiceCaller } from '../_shared/supabase.ts';
import { minutesOfDay } from '../_shared/time.ts';

const BodySchema = z.object({
  now: z.string().datetime({ offset: true }).optional(),
  user_id: z.string().uuid().optional(),
  dry_run: z.boolean().optional().default(false),
});

const USER_CONCURRENCY = 4;
const WEIGH_WINDOW_DAYS = 30;
const DAY_MIN = 1440;

type Settings = {
  timezone: string;
  quietStartMin: number;
  quietEndMin: number;
  hideNumbers: boolean;
  mutedTopics: notifications.NotificationTopic[];
  maxPerDay: number;
};

const DEFAULTS: Settings = {
  timezone: time.DEFAULT_TIME_ZONE,
  quietStartMin: 22 * 60 + 30,
  quietEndMin: 6 * 60 + 30,
  hideNumbers: false,
  mutedTopics: [],
  maxPerDay: 3,
};

type Outcome = { user_id: string; created: string[] } | { user_id: string; error: string };

async function subscribedUserIds(admin: Db, only: string | undefined): Promise<string[]> {
  let query = admin.from('push_subscriptions').select('user_id').limit(10_000);
  if (only) query = query.eq('user_id', only);
  const { data, error } = await query;
  if (error) throw error;
  return [...new Set((data ?? []).map((r) => r.user_id))];
}

async function loadSettings(admin: Db, userIds: readonly string[]): Promise<Map<string, Settings>> {
  const out = new Map<string, Settings>(userIds.map((id) => [id, { ...DEFAULTS }]));
  const topics = new Set<string>(notifications.NOTIFICATION_TOPICS);
  for (const ids of chunk(userIds)) {
    const [profiles, coach, prefs] = await Promise.all([
      admin.from('profiles').select('user_id, timezone').in('user_id', ids),
      admin.from('coach_settings').select('user_id, quiet_start, quiet_end, hide_numbers').in('user_id', ids),
      admin.from('notification_preferences').select('user_id, muted_topics, max_reminders_per_day').in('user_id', ids),
    ]);
    if (profiles.error) throw profiles.error;
    if (coach.error) throw coach.error;
    if (prefs.error) throw prefs.error;
    for (const p of profiles.data ?? []) {
      const s = out.get(p.user_id);
      if (s && time.isValidTimeZone(p.timezone)) s.timezone = p.timezone;
    }
    for (const c of coach.data ?? []) {
      const s = out.get(c.user_id);
      if (!s) continue;
      s.quietStartMin = minutesOfDay(c.quiet_start);
      s.quietEndMin = minutesOfDay(c.quiet_end);
      s.hideNumbers = c.hide_numbers;
    }
    for (const n of prefs.data ?? []) {
      const s = out.get(n.user_id);
      if (!s) continue;
      s.mutedTopics = n.muted_topics.filter((t): t is notifications.NotificationTopic => topics.has(t));
      s.maxPerDay = n.max_reminders_per_day;
    }
  }
  return out;
}

/** Which checks can produce a push right now – saves the per-user queries when none can. */
function openChecks(s: Settings, nowMin: number): { meal: boolean; water: boolean; weigh: boolean } {
  const muted = new Set(s.mutedTopics);
  const toBed = (((s.quietStartMin - nowMin) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return {
    meal: !muted.has('meal') && nowMin >= notifications.LUNCH_CHECK_MIN && nowMin < notifications.LUNCH_PUSH_UNTIL_MIN,
    water: !muted.has('water') && nowMin >= notifications.WATER_CHECK_MIN && toBed > notifications.WATER_PUSH_STOP_BEFORE_BED_MIN,
    weigh: !muted.has('weigh') && !s.hideNumbers && nowMin < notifications.WEIGH_BEFORE_MIN,
  };
}

async function remindUser(admin: Db, userId: string, s: Settings, now: Date, dryRun: boolean): Promise<string[]> {
  const today = time.localDate(now, s.timezone);
  const nowMin = time.localMinutesOfDay(now, s.timezone);
  if (notifications.inQuietHours(nowMin, s.quietStartMin, s.quietEndMin)) return [];
  const checks = openChecks(s, nowMin);
  if (!checks.meal && !checks.water && !checks.weigh) return [];

  const [existing, rest] = await Promise.all([
    admin.from('notifications').select('dedupe_key').eq('user_id', userId)
      .in('kind', [...notifications.REMINDER_KINDS]).like('dedupe_key', `%:${today}`),
    admin.from('rest_periods').select('id').eq('user_id', userId).lte('start_date', today).gte('end_date', today).limit(1),
  ]);
  if (existing.error) throw existing.error;
  if (rest.error) throw rest.error;
  if ((rest.data ?? []).length > 0) return [];
  const existingKeys = new Set((existing.data ?? []).map((r) => r.dedupe_key));
  if (existingKeys.size >= s.maxPerDay) return [];

  let lunchLogged: boolean | null = null;
  if (checks.meal) {
    const { data, error } = await admin.from('meal_entries').select('id, meal_items(id)')
      .eq('user_id', userId).eq('local_date', today).eq('meal_slot', 'lunch');
    if (error) throw error;
    lunchLogged = (data ?? []).some((m) => (m.meal_items ?? []).length > 0);
  }

  let lastWeighIn: { local_date: string; value: number } | null = null;
  if (checks.water || checks.weigh) {
    const { data, error } = await admin.from('health_samples').select('local_date, value, start_at')
      .eq('user_id', userId).eq('type', 'weight').gte('local_date', time.addDays(today, -(WEIGH_WINDOW_DAYS - 1)))
      .order('start_at', { ascending: false }).limit(1);
    if (error) throw error;
    const row = data?.[0];
    if (row) lastWeighIn = { local_date: row.local_date, value: Number(row.value) };
  }

  let waterMl: number | null = null;
  let waterTargetMl: number | null = null;
  if (checks.water && lastWeighIn && Number.isFinite(lastWeighIn.value) && lastWeighIn.value > 0) {
    const { data, error } = await admin.from('health_samples').select('value')
      .eq('user_id', userId).eq('type', 'water').eq('local_date', today);
    if (error) throw error;
    waterMl = (data ?? []).reduce((sum, r) => sum + Number(r.value), 0);
    // Same target as the app's reminder (HLT-01: ≈ 35 ml/kg from the latest weigh-in).
    waterTargetMl = health.waterTargetMl({ weightKg: lastWeighIn.value });
  }

  const due = notifications
    .dueReminders({
      today,
      nowMin,
      quietStartMin: s.quietStartMin,
      quietEndMin: s.quietEndMin,
      mutedTopics: s.mutedTopics,
      maxPerDay: s.maxPerDay,
      remindersToday: existingKeys.size,
      resting: false,
      hideNumbers: s.hideNumbers,
      lunchLogged,
      waterMl,
      waterTargetMl,
      daysSinceWeighIn: checks.weigh && lastWeighIn ? time.diffDays(lastWeighIn.local_date, today) : null,
      unattended: true,
    })
    .filter((r) => !existingKeys.has(r.dedupeKey));
  if (due.length === 0) return [];
  if (!dryRun) await insertNotifications(admin, userId, due);
  return due.map((r) => r.kind);
}

serve(async (req) => {
  await requireServiceCaller(req);
  const body = await readJson(req, BodySchema);
  const admin = createAdminClient();
  const now = body.now ? new Date(body.now) : new Date();

  const userIds = await subscribedUserIds(admin, body.user_id);
  const settings = await loadSettings(admin, userIds);

  const outcomes: Outcome[] = [];
  const queue = [...userIds];
  const worker = async () => {
    for (let userId = queue.shift(); userId; userId = queue.shift()) {
      try {
        const created = await remindUser(admin, userId, settings.get(userId) ?? DEFAULTS, now, body.dry_run);
        if (created.length > 0) outcomes.push({ user_id: userId, created });
      } catch (err) {
        const message = err instanceof Error ? err.message : JSON.stringify(err);
        console.error('send-reminders failed', userId, message);
        outcomes.push({ user_id: userId, error: message });
      }
    }
  };
  await Promise.all(Array.from({ length: USER_CONCURRENCY }, worker));

  const created = outcomes.flatMap((o) => ('created' in o ? o.created : []));
  return json({
    users: userIds.length,
    reminders: created.length,
    failed: outcomes.filter((o) => 'error' in o).length,
    dry_run: body.dry_run,
    outcomes: outcomes.length <= 50 ? outcomes : outcomes.filter((o) => 'error' in o),
  });
});
