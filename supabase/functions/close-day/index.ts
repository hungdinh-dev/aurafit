// POST /functions/v1/close-day  (service only: Bearer Vault cron_secret, CRON_SECRET or service role key)
// Called hourly by pg_cron (see migrations/…_close_day_cron.sql). For every user whose local
// clock passed 03:00 of the next day (public.due_close_days), and for each of their due days D:
//   1. sessions.ts       ends the workouts nobody ended (WRK-26; how long it waits: ADM-22);
//   2. records.ts        rebuilds the personal records of the exercises trained lately (WRK-07);
//   3. coach-adapter.ts  scores D−7 … D−1 again: what was logged late counts (public.apply_recompute_days);
//   4. coach-adapter.ts  closes D from that state (public.apply_close_day: never twice);
//   5. notify.ts         writes the in-app notifications of steps 3 and 4.
// Steps 1–3 repair older data: a failure there is logged and D is still closed from what is stored.
// The user waits for the next run only when coach_state changed in the meantime, or when nobody knows
// whether step 3 was written.
// All rows are read once per day to close (load.ts); build.ts turns them into days. Then: duo
// streaks, notifications older than 30 days, usage events older than 180 days.
//
// Body (all optional):
//   now                ISO timestamp, instead of the current time
//   user_id            uuid, only this user
//   max_backfill_days  1–14 (3): days back that can still be due
//   limit              number of due days per run (500)
//   recompute_days     7–400 (7). More than 7 = one full run over the history: every record is
//                      rebuilt, users without a due day are included (up to their last closed day)
//                      and nobody is notified
//   dry_run            returns what would be written and writes nothing. Only the first due day of a
//                      user: the next ones start from what this one stores
import { z } from 'zod';
import type { Json } from '@aurafit/db';
import { BACKFILL_DAYS } from '../../../packages/core/src/coach/rules.ts';
import { DEFAULT_TRAINING_RULES, parseTrainingRules, type TrainingRules } from '../../../packages/core/src/workout/trainingRules.ts';
import { json, readJson, serve } from '../_shared/http.ts';
import { insertNotifications, pruneNotifications } from '../_shared/notify.ts';
import { createAdminClient, type Db, requireServiceCaller } from '../_shared/supabase.ts';
import { addDays } from '../_shared/time.ts';
import {
  buildCoachState, closeLoadedDay, ENGINE_NAME, nothingRecomputed, recomputeWindow, type WindowRecompute,
} from './coach-adapter.ts';
import { updateDuoStreaks } from './duo.ts';
import { fetchAll, loadWindow } from './load.ts';
import { notificationsForRun, type RunNews } from './notify.ts';
import { type RebuiltRecords, rebuildRecords, withRecords } from './records.ts';
import { type EndedSession, planSessionEnds, storeSessionEnds, withSessionEnds } from './sessions.ts';
import type { CloseDayPayload, RecomputePayload, WindowRows } from './types.ts';

const BodySchema = z.object({
  now: z.string().datetime({ offset: true }).optional(),
  user_id: z.string().uuid().optional(),
  max_backfill_days: z.number().int().min(1).max(14).optional().default(3),
  limit: z.number().int().min(1).max(5000).optional().default(500),
  // Not fewer: a missed day becomes final on its last night in the window.
  recompute_days: z.number().int().min(BACKFILL_DAYS).max(400).optional().default(BACKFILL_DAYS),
  dry_run: z.boolean().optional().default(false),
});

const USER_CONCURRENCY = 4;
/** ADM-02: usage events are kept 180 days. */
const USAGE_TTL_DAYS = 180;

interface Options { now: Date; dryRun: boolean; full: boolean; rules: TrainingRules }

/** What steps 1–3 did (or would do). */
interface Repairs {
  sessions_ended: number;
  records_rebuilt: number;
  days_recomputed: number;
  /** Steps that failed (see the function logs); the day was closed without them. */
  failed_steps: string[];
}

type Outcome =
  & { user_id: string; local_date: string }
  & (
    // `recomputed`: nothing was due. `state_changed`: coach_state is (or may be) newer than what this
    // run read, the next run goes on from there.
    | ({ status: 'applied' | 'already_closed' | 'recomputed' | 'state_changed' } & Repairs)
    | ({
      status: 'dry_run'; sessions: EndedSession[]; records: RebuiltRecords;
      recompute: RecomputePayload | null; payload: CloseDayPayload | null;
    } & Repairs)
    | { status: 'error'; error: string }
  );

/**
 * The database answered and refused: nothing was written. Without such an answer (timeout, lost
 * connection: SQLSTATE 08…, PGRST0…) the call may still have been stored.
 */
const wasRefused = (status: number, code: string) => status > 0 && /^(?!08)[0-9A-Z]{5}$|^PGRST[1-3]/.test(code);

const messageOf = (err: unknown) => (err instanceof Error ? err.message : JSON.stringify(err));

/** One user-day. `close` = false: the day is closed already, only the days up to it are scored again. */
async function runDay(
  admin: Db, who: { userId: string; timezone: string }, day: { date: string; from: string; close: boolean }, opts: Options,
): Promise<Outcome> {
  const { userId } = who;
  const at = { user_id: userId, local_date: day.date };
  const done: Repairs = { sessions_ended: 0, records_rebuilt: 0, days_recomputed: 0, failed_steps: [] };
  const attempt = async <T>(step: string, otherwise: T, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      console.error(`close-day: ${step} failed`, userId, day.date, messageOf(err));
      done.failed_steps.push(step);
      return otherwise;
    }
  };

  try {
    let rows: WindowRows = await loadWindow(admin, who, day.from, day.date);

    const sessions = await attempt<EndedSession[]>('sessions', [], async () => {
      const ended = planSessionEnds(rows, opts.now, opts.rules.autoEndHours);
      if (!opts.dryRun) await storeSessionEnds(admin, rows, ended);
      return ended;
    });
    rows = withSessionEnds(rows, sessions);
    done.sessions_ended = sessions.length;

    const records = await attempt<RebuiltRecords>('records', { exercises: [], records: [] }, () =>
      rebuildRecords(admin, rows, { all: opts.full, dryRun: opts.dryRun }));
    rows = withRecords(rows, records);
    done.records_rebuilt = records.exercises.length;

    const start = buildCoachState(rows);
    let stop = false;
    const redone = await attempt<WindowRecompute>('recompute', nothingRecomputed(start.state), async () => {
      const r = recomputeWindow(rows, start.state, opts.now);
      if (r.payload && !opts.dryRun) {
        stop = true; // closing from a state that is out of date would take back what was just given
        const { data, error, status } = await admin.rpc('apply_recompute_days', { p: r.payload as unknown as Json });
        stop = error ? !wasRefused(status, error.code) : data !== true;
        if (error) throw error;
      }
      return r;
    });
    if (stop) return { ...at, ...done, status: 'state_changed' };
    done.days_recomputed = redone.payload?.days.length ?? 0;

    const news: RunNews = {
      date: day.date, closed: [], recomputed: redone, tierBefore: start.state.auraTier, tierAfter: redone.state.auraTier,
    };
    try {
      const closed = day.close ? closeLoadedDay(rows, { state: redone.state, ledger: start.ledger }) : null;
      if (opts.dryRun) {
        return { ...at, ...done, status: 'dry_run', sessions, records, recompute: redone.payload, payload: closed?.payload ?? null };
      }
      if (!closed) return { ...at, ...done, status: 'recomputed' };
      const { data, error } = await admin.rpc('apply_close_day', { p: closed.payload as unknown as Json });
      if (error) throw error;
      if (!data) return { ...at, ...done, status: 'already_closed' };
      news.closed = closed.events;
      news.tierAfter = closed.state.auraTier;
      await pruneNotifications(admin, userId);
      return { ...at, ...done, status: 'applied' };
    } finally {
      // Also when closing failed: the older days have been stored. Best effort, never throws.
      if (!opts.dryRun && !opts.full) await insertNotifications(admin, userId, notificationsForRun(news));
    }
  } catch (err) {
    const error = messageOf(err);
    if (error.startsWith('day_already_closed:')) return { ...at, ...done, status: 'already_closed' };
    console.error('close-day failed', userId, day.date, error);
    return { ...at, status: 'error', error };
  }
}

/** Users who have a closed day, with the last one (full run: they may have nothing due). */
async function lastClosedDays(admin: Db, userId?: string): Promise<{ user_id: string; timezone: string; local_date: string }[]> {
  const [profiles, states] = await Promise.all([
    fetchAll((a, b) => {
      const q = admin.from('profiles').select('user_id, timezone').not('onboarding_completed_at', 'is', null);
      return (userId ? q.eq('user_id', userId) : q).order('user_id').range(a, b);
    }),
    fetchAll((a, b) => {
      const q = admin.from('coach_state').select('user_id, last_closed_date').not('last_closed_date', 'is', null);
      return (userId ? q.eq('user_id', userId) : q).order('user_id').range(a, b);
    }),
  ]);
  const last = new Map(states.map((s) => [s.user_id, s.last_closed_date]));
  return profiles.flatMap((p) => {
    const local_date = last.get(p.user_id);
    return local_date ? [{ user_id: p.user_id, timezone: p.timezone, local_date }] : [];
  });
}

/** The published training rules (ADM-22), else the built-in ones: the close never stops because of them. */
async function loadTrainingRules(admin: Db): Promise<TrainingRules> {
  try {
    const { data, error } = await admin.from('app_config_versions').select('body').eq('key', 'training')
      .order('version', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    if (!data) return DEFAULT_TRAINING_RULES;
    const rules = parseTrainingRules(data.body);
    if (rules) return rules;
    console.error('close-day: unusable training rules, using the defaults');
  } catch (err) {
    console.error('close-day: training rules not read, using the defaults', messageOf(err));
  }
  return DEFAULT_TRAINING_RULES;
}

async function pruneUsageEvents(admin: Db): Promise<void> {
  const cutoff = new Date(Date.now() - USAGE_TTL_DAYS * 86_400_000).toISOString();
  const { error } = await admin.from('usage_events').delete().lt('created_at', cutoff);
  if (error) console.error('usage events prune failed', error.message);
}

serve(async (req) => {
  await requireServiceCaller(req);
  const body = await readJson(req, BodySchema);
  const admin = createAdminClient();
  const opts: Options = {
    now: body.now ? new Date(body.now) : new Date(),
    dryRun: body.dry_run,
    full: body.recompute_days > BACKFILL_DAYS,
    rules: await loadTrainingRules(admin),
  };

  const { data: due, error } = await admin.rpc('due_close_days', {
    p_now: opts.now.toISOString(),
    p_max_backfill: body.max_backfill_days,
    p_limit: body.limit,
  });
  if (error) throw error;

  // Days of one user must be closed in date order (state carries over); users run in parallel.
  const byUser = new Map<string, { timezone: string; days: string[]; close: boolean }>();
  for (const row of due ?? []) {
    if (body.user_id && row.user_id !== body.user_id) continue;
    const user = byUser.get(row.user_id) ?? { timezone: row.timezone, days: [], close: true };
    user.days.push(row.local_date);
    byUser.set(row.user_id, user);
  }
  if (opts.full) {
    for (const u of await lastClosedDays(admin, body.user_id)) {
      if (!byUser.has(u.user_id)) byUser.set(u.user_id, { timezone: u.timezone, days: [u.local_date], close: false });
    }
  }

  const outcomes: Outcome[] = [];
  const queue = [...byUser.entries()];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [userId, { timezone, days, close }] = next;
      let back = body.recompute_days;
      for (const date of days.sort()) {
        const outcome = await runDay(admin, { userId, timezone }, { date, from: addDays(date, -back), close }, opts);
        outcomes.push(outcome);
        // Stop on error or when another run changed the state (later days wait for the next run). In
        // a dry run later days would be computed from unsaved state.
        if (outcome.status === 'error' || outcome.status === 'state_changed' || opts.dryRun) break;
        // The long window has been scored: the next days only need the usual one.
        back = BACKFILL_DAYS;
      }
    }
  };
  await Promise.all(Array.from({ length: USER_CONCURRENCY }, worker));

  const count = (status: Outcome['status']) => outcomes.filter((o) => o.status === status).length;
  const total = (key: 'sessions_ended' | 'records_rebuilt' | 'days_recomputed') =>
    outcomes.reduce((n, o) => n + (o.status === 'error' ? 0 : o[key]), 0);
  const appliedDates = outcomes.filter((o) => o.status === 'applied').map((o) => o.local_date);
  const duoUpdated = opts.dryRun || appliedDates.length === 0 ? 0 : await updateDuoStreaks(admin, appliedDates);
  if (!opts.dryRun) await pruneUsageEvents(admin);

  return json({
    engine: ENGINE_NAME,
    due: due?.length ?? 0,
    applied: count('applied'),
    already_closed: count('already_closed'),
    state_changed: count('state_changed'),
    failed: count('error'),
    days_recomputed: total('days_recomputed'),
    sessions_ended: total('sessions_ended'),
    records_rebuilt: total('records_rebuilt'),
    duo_streaks_updated: duoUpdated,
    outcomes: opts.dryRun || outcomes.length <= 50
      ? outcomes
      : outcomes.filter((o) => o.status === 'error' || o.failed_steps.length > 0),
  });
});
