// POST /functions/v1/send-reminders  (service only: Bearer Vault cron_secret, CRON_SECRET or service role key)
//
// NTF-04 while the app is closed. Called every 15 minutes by pg_cron (see
// migrations/20261219000000_web_push.sql). For every user with a push subscription it applies the
// same rules as the app (`notifications.dueReminders` in @aurafit/core, `unattended: true`):
// lunch not logged by 14:00, water clearly behind the day's pace from 15:00, no weigh-in for
// 3 days in the morning, (WRK-35) today's planned session about to start, and (WRK-48) in the
// evening before a public holiday, the sessions planned on its days off – never in quiet
// hours or rest mode, within the daily cap, muted topics respected.
//
// Workout reminder: today's session is resolved like the app's calendar (`workout.resolveCalendar`
// over the active program, `training_day_overrides` incl. WRK-36 'instead', recurring sports).
// When it has `start_time` + `remind_before_min` and is not done or under way, it is passed to
// `dueReminders` as the `workout` fact. To keep queries low, the active programs and their sessions
// with a reminder are read once for all users; the calendar inputs are read only for a user with a
// reminder window open now.
//
// Due reminders are inserted into `notifications` (same dedupe keys as the app, so a reminder
// exists once whoever creates it); send-push delivers them within a minute.
//
// People without a subscription are skipped: their reminders are created by the app when it opens.
//
// Body (all optional): { now?: ISO timestamp, user_id?: uuid, dry_run?: boolean }
import { z } from 'zod';
import type { Tables } from '@aurafit/db';
import { notifications, time } from '@aurafit/core';
// Workout and water helpers come from their own files, not the `workout` / `health` namespaces: a
// namespace import keeps every export (the ~900-exercise catalog, the program templates) in the bundle,
// which then grows past what the MCP deploy tool can upload in one call (237 KB instead of ~60 KB).
import { waterTargetMl as computeWaterTargetMl } from '../../../packages/core/src/health/water.ts';
import {
  type CalendarDay,
  type CalendarProgram,
  type OverrideAction,
  type OverrideKind,
  resolveCalendar,
} from '../../../packages/core/src/workout/calendar.ts';
import { completedInWeek, planToday } from '../../../packages/core/src/workout/schedule.ts';
import { SPORT_INTENSITIES, type SessionHandling, type SportIntensity } from '../../../packages/core/src/workout/sports.ts';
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

type ProgramRow = Pick<
  Tables<'programs'>,
  'id' | 'user_id' | 'started_on' | 'total_weeks' | 'schedule_mode' | 'days_per_week' | 'next_rotation_index'
>;

/** A planned session with a start time and a reminder lead (WRK-35). */
type SessionReminder = notifications.WorkoutReminderFact & { id: string };

/** The user's active program and its sessions that carry a reminder (none is fine: holidays need the program only). */
type WorkoutPlan = { program: ProgramRow; reminders: Map<string, SessionReminder> };

const OVERRIDE_KINDS: readonly OverrideKind[] = ['moved', 'skipped', 'sport', 'rest', 'swap'];
const OVERRIDE_ACTIONS: readonly OverrideAction[] = ['replace', 'shift', 'lighter', 'keep', 'move', 'swap', 'instead'];
const HANDLINGS: readonly SessionHandling[] = ['replace', 'shift', 'lighter', 'keep'];

const pick = <T extends string>(list: readonly T[], value: string | null | undefined, fallback: T): T =>
  value && (list as readonly string[]).includes(value) ? (value as T) : fallback;

const intensityOf = (v: string | null | undefined): SportIntensity | null =>
  v && (SPORT_INTENSITIES as readonly string[]).includes(v) ? (v as SportIntensity) : null;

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

/**
 * Active program of each user (latest when several) and its planned sessions that have both a
 * start time and a reminder lead. Two queries per chunk of users, whatever the user count.
 */
async function loadWorkoutPlans(admin: Db, userIds: readonly string[]): Promise<Map<string, WorkoutPlan>> {
  const out = new Map<string, WorkoutPlan>();
  for (const ids of chunk(userIds)) {
    const { data: programs, error } = await admin.from('programs')
      .select('id, user_id, started_on, total_weeks, schedule_mode, days_per_week, next_rotation_index')
      .in('user_id', ids).eq('status', 'active').order('created_at', { ascending: false });
    if (error) throw error;
    const byProgram = new Map<string, WorkoutPlan>();
    for (const p of programs ?? []) {
      if (out.has(p.user_id)) continue;
      const plan: WorkoutPlan = { program: p, reminders: new Map() };
      out.set(p.user_id, plan);
      byProgram.set(p.id, plan);
    }
    if (byProgram.size === 0) continue;
    const { data: sessions, error: sErr } = await admin.from('planned_sessions')
      .select('id, program_id, name, start_time, remind_before_min')
      .in('program_id', [...byProgram.keys()])
      .not('start_time', 'is', null).not('remind_before_min', 'is', null);
    if (sErr) throw sErr;
    for (const s of sessions ?? []) {
      const plan = byProgram.get(s.program_id);
      if (!plan || s.start_time === null || s.remind_before_min === null) continue;
      plan.reminders.set(s.id, { id: s.id, name: s.name, startMin: minutesOfDay(s.start_time), remindBeforeMin: s.remind_before_min });
    }
  }
  return out;
}

/** Which checks can produce a push right now – saves the per-user queries when none can. */
function openChecks(
  s: Settings,
  nowMin: number,
  plan: WorkoutPlan | undefined,
): { meal: boolean; water: boolean; weigh: boolean; workout: boolean } {
  const muted = new Set(s.mutedTopics);
  const toBed = (((s.quietStartMin - nowMin) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return {
    meal: !muted.has('meal') && nowMin >= notifications.LUNCH_CHECK_MIN && nowMin < notifications.LUNCH_PUSH_UNTIL_MIN,
    water: !muted.has('water') && nowMin >= notifications.WATER_CHECK_MIN && toBed > notifications.WATER_PUSH_STOP_BEFORE_BED_MIN,
    weigh: !muted.has('weigh') && !s.hideNumbers && nowMin < notifications.WEIGH_BEFORE_MIN,
    // Some session of the program has its reminder window open now (which one is today's is
    // resolved only then).
    workout: !muted.has('workout') && !!plan &&
      [...plan.reminders.values()].some((r) => notifications.workoutReminderDue(r, nowMin)),
  };
}

/**
 * Calendar days `from` … `to` after the user's changes, and whether a workout is done or under way
 * today. Four queries in parallel, run only when a reminder needs them.
 */
async function planDays(
  admin: Db,
  userId: string,
  p: ProgramRow,
  today: string,
  from: string,
  to: string,
): Promise<{ days: CalendarDay[]; trainedToday: boolean }> {
  const startedOn = p.started_on < today ? p.started_on : today;
  const [sessions, overrides, recurring, done] = await Promise.all([
    admin.from('planned_sessions').select('id, name, week_no, day_of_week, rotation_index, is_deload')
      .eq('program_id', p.id),
    admin.from('training_day_overrides')
      .select('id, local_date, kind, action, to_date, sport, minutes, intensity, batch_id, note, replacement_session_id')
      .eq('user_id', userId).gte('local_date', startedOn).order('local_date'),
    admin.from('recurring_activities').select('id, weekday, sport, minutes, intensity, action, starts_on, ends_on')
      .eq('user_id', userId),
    admin.from('workout_sessions').select('id, local_date, planned_session_id, status')
      .eq('user_id', userId).gte('local_date', startedOn).in('status', ['completed', 'in_progress']),
  ]);
  if (sessions.error) throw sessions.error;
  if (overrides.error) throw overrides.error;
  if (recurring.error) throw recurring.error;
  if (done.error) throw done.error;

  const trainedToday = (done.data ?? []).some((d) => d.local_date === today);
  const completed = (done.data ?? []).filter((d) => d.status === 'completed');

  const program: CalendarProgram = {
    startedOn: p.started_on,
    totalWeeks: p.total_weeks ?? 8,
    scheduleMode: p.schedule_mode === 'rotation' ? 'rotation' : 'weekday',
    daysPerWeek: p.days_per_week,
    nextRotationIndex: p.next_rotation_index,
    // `focus` only labels the calendar cards; the layout does not read it.
    sessions: (sessions.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      weekNo: s.week_no,
      dayOfWeek: s.day_of_week,
      rotationIndex: s.rotation_index,
      isDeload: s.is_deload,
      focus: 'full',
    })),
  };

  let rotationTodayDue: boolean | undefined;
  if (program.scheduleMode === 'rotation') {
    const doneDates = completed.map((d) => d.local_date).sort();
    rotationTodayDue = planToday({
      mode: 'rotation',
      today,
      nextRotationIndex: program.nextRotationIndex,
      daysPerWeek: program.daysPerWeek,
      lastCompletedDate: doneDates[doneDates.length - 1] ?? null,
      completedThisWeek: completedInWeek(doneDates, today),
    }).sessionIndex !== null;
  }

  const days = resolveCalendar({
    program,
    from,
    to,
    today,
    done: completed.map((d) => ({ id: d.id, localDate: d.local_date, plannedSessionId: d.planned_session_id })),
    overrides: (overrides.data ?? []).map((o) => ({
      id: o.id,
      localDate: o.local_date,
      kind: pick(OVERRIDE_KINDS, o.kind, 'skipped'),
      action: pick(OVERRIDE_ACTIONS, o.action, 'keep'),
      toDate: o.to_date,
      sport: o.sport,
      minutes: o.minutes,
      intensity: intensityOf(o.intensity),
      batchId: o.batch_id,
      note: o.note,
      replacementSessionId: o.replacement_session_id,
    })),
    recurring: (recurring.data ?? []).map((r) => ({
      id: r.id,
      weekday: r.weekday,
      sport: r.sport,
      minutes: r.minutes,
      intensity: intensityOf(r.intensity) ?? 'moderate',
      action: pick(HANDLINGS, r.action, 'keep'),
      startsOn: r.starts_on,
      endsOn: r.ends_on,
    })),
    rotationTodayDue,
  });
  return { days, trainedToday };
}

/**
 * Today's planned session after the user's changes, as the reminder fact; null when there is none,
 * it has no reminder, or a workout is already done or under way today (the app's calendar shows the
 * day as done too).
 */
async function todayWorkout(
  admin: Db,
  userId: string,
  plan: WorkoutPlan,
  today: string,
): Promise<notifications.WorkoutReminderFact | null> {
  const { days: [day], trainedToday } = await planDays(admin, userId, plan.program, today, today, today);
  if (trainedToday) return null;
  if (!day?.session || day.status === 'done') return null;
  const reminder = plan.reminders.get(day.session.id);
  return reminder ? { startMin: reminder.startMin, remindBeforeMin: reminder.remindBeforeMin, name: reminder.name } : null;
}

/** WRK-48: the sessions planned on the holiday that starts tomorrow. */
async function holidayAhead(
  admin: Db,
  userId: string,
  plan: WorkoutPlan,
  today: string,
  holiday: time.Holiday,
): Promise<notifications.HolidayReminderFact | null> {
  const { days } = await planDays(admin, userId, plan.program, today, holiday.from, holiday.to);
  return notifications.holidayReminderFact(holiday, days);
}

async function remindUser(
  admin: Db,
  userId: string,
  s: Settings,
  plan: WorkoutPlan | undefined,
  now: Date,
  dryRun: boolean,
): Promise<string[]> {
  const today = time.localDate(now, s.timezone);
  const nowMin = time.localMinutesOfDay(now, s.timezone);
  if (notifications.inQuietHours(nowMin, s.quietStartMin, s.quietEndMin)) return [];
  const checks = openChecks(s, nowMin, plan);
  const holiday = plan && nowMin >= notifications.HOLIDAY_REMIND_MIN && !s.mutedTopics.includes('workout')
    ? time.holidayTomorrow(today)
    : null;
  if (!checks.meal && !checks.water && !checks.weigh && !checks.workout && !holiday) return [];

  const [existing, rest] = await Promise.all([
    admin.from('notifications').select('dedupe_key').eq('user_id', userId)
      .in('kind', [...notifications.REMINDER_KINDS]).like('dedupe_key', `%:${today}`),
    admin.from('rest_periods').select('id').eq('user_id', userId).lte('start_date', today).gte('end_date', today).limit(1),
  ]);
  if (existing.error) throw existing.error;
  if (rest.error) throw rest.error;
  if ((rest.data ?? []).length > 0) return [];
  const existingKeys = new Set((existing.data ?? []).map((r) => r.dedupe_key));
  const tellHoliday = holiday !== null && !existingKeys.has(`workout_reminder:holiday:${today}`);
  // The holiday reminder comes on top of the daily cap (see dueReminders).
  if (existingKeys.size >= s.maxPerDay && !tellHoliday) return [];

  // Started now so it runs alongside the meal / weight queries below.
  const workoutFact: Promise<notifications.WorkoutReminderFact | null> =
    checks.workout && plan && !existingKeys.has(`workout_reminder:${today}`)
      ? todayWorkout(admin, userId, plan, today)
      : Promise.resolve(null);
  // Mark as handled: if a query above throws first, this must not become an unhandled rejection.
  // A failure of its own is still thrown where it is awaited.
  workoutFact.catch(() => {});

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
    waterTargetMl = computeWaterTargetMl({ weightKg: lastWeighIn.value });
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
      workout: await workoutFact,
      holiday: tellHoliday && holiday && plan ? await holidayAhead(admin, userId, plan, today, holiday) : null,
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
  const [settings, plans] = await Promise.all([loadSettings(admin, userIds), loadWorkoutPlans(admin, userIds)]);

  const outcomes: Outcome[] = [];
  const queue = [...userIds];
  const worker = async () => {
    for (let userId = queue.shift(); userId; userId = queue.shift()) {
      try {
        const created = await remindUser(admin, userId, settings.get(userId) ?? DEFAULTS, plans.get(userId), now, body.dry_run);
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
