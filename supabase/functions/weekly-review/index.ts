// POST /functions/v1/weekly-review
//
// Two callers:
//  • User (JWT)
//    – without an action: the weekly summary (last 7 closed days) and the latest stored review of the
//      daily burn → { summary, tdee_review }. No writes.
//    – { "action": "review", "week_end": "<Sunday>" }, from that Sunday to Wednesday: the weekly meeting
//      asks for the review of that week with what is logged by now → { tdee_review } (null = no target
//      with a known burn). It replaces the stored row unless the user has answered it.
//  • Service (Bearer CRON_SECRET / service role, hourly on Sun–Mon UTC via pg_cron): for each user
//    whose local time is Sunday ≥ 20:00, runs core `reviewTdee` and stores the result in
//    `tdee_reviews` (one row per user and Sunday). A proposal sends a notification; without one, an
//    open weekly meeting (core `meetingDue`) does.
// Neither ever writes a target: calories change only when the user accepts (PO, 2026-12-29).
// Spec: lifestyle.md §2 (Sunday TDEE), progress-insights.md (weekly summary), nutrition.md §1.6.
import { z } from 'zod';
import type { Tables } from '@aurafit/db';
import { planStart } from '../../../packages/core/src/coach/planWeek.ts';
import { meetingDue, meetingWeek } from '../../../packages/core/src/coach/weekReview.ts';
import { isValidLocalDate } from '../../../packages/core/src/time/dates.ts';
import { DEFAULT_TIME_ZONE } from '../../../packages/core/src/time/timezone.ts';
import { HttpError, json, readJson, serve } from '../_shared/http.ts';
import { insertNotifications } from '../_shared/notify.ts';
import { createAdminClient, type Db, isServiceCaller, requireUser } from '../_shared/supabase.ts';
import { addDays, isoWeekday, localDateOf, localTimeOf, minutesOfDay } from '../_shared/time.ts';
import { DECLINE_PAUSE_DAYS, LEARNING_DAYS, LIVE_DAYS, type ReviewRow, type ReviewRows, weeklyTdeeReview } from './adaptive.ts';

const BodySchema = z.object({
  now: z.string().datetime({ offset: true }).optional(),
  dry_run: z.boolean().optional().default(false),
  action: z.literal('review').optional(),
  week_end: z.string().optional(),
});

/** The function was deployed before the migration of this table (20261229110100_weekly_rhythm.sql). */
const isMissingTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01';

interface WeeklySummary {
  week_end: string;
  days_closed: number;
  /** Days without food have no score: they are left out here and in `best_day`. */
  avg_score: number | null;
  passed_days: number;
  best_day: { local_date: string; total: number } | null;
  avg_kcal_in: number | null;
  avg_protein_g: number | null;
  weight_trend_change_kg: number | null;
}

async function weeklySummary(db: Db, userId: string, weekEnd: string): Promise<WeeklySummary> {
  const from = addDays(weekEnd, -6);
  const [scores, summaries] = await Promise.all([
    db.from('daily_scores').select('local_date, total, result').eq('user_id', userId)
      .gte('local_date', from).lte('local_date', weekEnd).order('local_date'),
    db.from('daily_summaries').select('local_date, kcal_in, protein_g, weight_trend_kg').eq('user_id', userId)
      .gte('local_date', from).lte('local_date', weekEnd).order('local_date'),
  ]);
  if (scores.error) throw scores.error;
  if (summaries.error) throw summaries.error;
  const scored = scores.data.filter((d) => d.result !== 'incomplete');
  const logged = summaries.data.filter((d) => Number(d.kcal_in) > 0);
  const trend = summaries.data.filter((d) => d.weight_trend_kg !== null);
  const best = scored.reduce<{ local_date: string; total: number } | null>(
    (acc, d) => (!acc || d.total > acc.total ? { local_date: d.local_date, total: d.total } : acc), null);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return {
    week_end: weekEnd,
    days_closed: scores.data.length,
    avg_score: avg(scored.map((d) => d.total)),
    passed_days: scored.filter((d) => d.result === 'pass' || d.result === 'excellent').length,
    best_day: best,
    avg_kcal_in: avg(logged.map((d) => Number(d.kcal_in))),
    avg_protein_g: avg(logged.map((d) => Number(d.protein_g))),
    weight_trend_change_kg: trend.length >= 2
      ? Math.round((Number(trend[trend.length - 1]!.weight_trend_kg) - Number(trend[0]!.weight_trend_kg)) * 100) / 100
      : null,
  };
}

async function loadReviewRows(admin: Db, userId: string, reviewDate: string): Promise<ReviewRows> {
  const liveFrom = addDays(reviewDate, -LIVE_DAYS);
  const [profile, targets, days, meals, weighIns, marks, declined] = await Promise.all([
    admin.from('profiles').select('sex, birth_date, height_cm').eq('user_id', userId).maybeSingle(),
    admin.from('nutrition_targets').select('effective_from, created_at, reason, tdee_kcal, kcal, explanation')
      .eq('user_id', userId).lte('effective_from', reviewDate)
      .order('effective_from', { ascending: false }).order('created_at', { ascending: false }),
    admin.from('daily_summaries').select('local_date, kcal_in, weight_kg, weight_trend_kg').eq('user_id', userId)
      .gte('local_date', addDays(reviewDate, -LEARNING_DAYS)).lt('local_date', reviewDate).order('local_date'),
    admin.from('meal_entries').select('local_date, meal_items(kcal)').eq('user_id', userId)
      .gte('local_date', liveFrom).lt('local_date', reviewDate),
    admin.from('health_samples').select('local_date, value, source, start_at').eq('user_id', userId).eq('type', 'weight')
      .gte('local_date', liveFrom).lt('local_date', reviewDate),
    admin.from('intake_day_marks').select('local_date, mark').eq('user_id', userId)
      .gte('local_date', addDays(reviewDate, -LEARNING_DAYS)).lt('local_date', reviewDate),
    // One more day than needed: the exact count is in the user's time zone.
    admin.from('tdee_reviews').select('tdee_current_kcal, tdee_proposed_kcal, decided_at').eq('user_id', userId)
      .eq('decision', 'declined').gte('decided_at', addDays(reviewDate, -DECLINE_PAUSE_DAYS - 1)),
  ]);
  const failed = [profile, targets, days, meals, weighIns, declined].find((r) => r.error);
  if (failed) throw failed.error;
  if (marks.error && !isMissingTable(marks.error)) throw marks.error;
  return {
    profile: profile.data,
    targets: targets.data ?? [],
    days: days.data ?? [],
    meals: meals.data ?? [],
    weighIns: weighIns.data ?? [],
    marks: marks.data ?? [],
    declined: declined.data ?? [],
  };
}

type Outcome =
  & { user_id: string }
  & (
    | { status: 'already_reviewed'; proposed: boolean }
    | { status: 'no_tdee' }
    | { status: 'stored' | 'dry_run'; review: ReviewRow }
    | { status: 'error'; error: string }
  );

async function storedReview(admin: Db, userId: string, reviewDate: string): Promise<Tables<'tdee_reviews'> | null> {
  const { data, error } = await admin.from('tdee_reviews').select('*').eq('user_id', userId).eq('review_date', reviewDate).maybeSingle();
  if (error) throw error;
  return data;
}

async function reviewUser(admin: Db, who: { userId: string; timezone: string }, reviewDate: string, dryRun: boolean): Promise<Outcome> {
  const at = { user_id: who.userId };
  try {
    const existing = await storedReview(admin, who.userId, reviewDate);
    if (existing) return { ...at, status: 'already_reviewed', proposed: existing.status === 'proposed' };

    const review = weeklyTdeeReview(await loadReviewRows(admin, who.userId, reviewDate), reviewDate, who.timezone);
    if (!review) return { ...at, status: 'no_tdee' };
    if (dryRun) return { ...at, status: 'dry_run', review };

    const stored = await admin.from('tdee_reviews')
      .upsert({ ...at, ...review }, { onConflict: 'user_id,review_date', ignoreDuplicates: true }).select('id');
    if (stored.error) throw stored.error;
    if (stored.data.length === 0) return { ...at, status: 'already_reviewed', proposed: review.status === 'proposed' }; // another run was faster
    if (review.tdee_proposed_kcal !== null) {
      await insertNotifications(admin, who.userId, [{
        kind: 'tdee_proposed',
        params: { tdeeFrom: review.tdee_current_kcal, tdeeTo: review.tdee_proposed_kcal },
        link: '/plan',
        dedupeKey: `tdee_proposed:${reviewDate}`,
      }]);
    }
    return { ...at, status: 'stored', review };
  } catch (err) {
    const error = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('weekly-review failed', who.userId, reviewDate, error);
    return { ...at, status: 'error', error };
  }
}

/** The review of the week the user is looking back on, worked out again unless it has an answer. */
async function reviewOnRequest(userId: string, weekEnd: string | undefined): Promise<Tables<'tdee_reviews'> | null> {
  if (!weekEnd || !isValidLocalDate(weekEnd) || isoWeekday(weekEnd) !== 7) {
    throw new HttpError(400, 'invalid_week_end', 'week_end must be a Sunday, YYYY-MM-DD');
  }
  const admin = createAdminClient();
  const profile = await admin.from('profiles').select('timezone').eq('user_id', userId).maybeSingle();
  if (profile.error) throw profile.error;
  const timezone = profile.data?.timezone ?? DEFAULT_TIME_ZONE;
  // The clock of the server, never `now` of the body: this one writes.
  if (meetingWeek(localDateOf(new Date(), timezone))?.weekEnd !== weekEnd) {
    throw new HttpError(400, 'outside_review_window', 'A week can be reviewed from its Sunday to the Wednesday after it');
  }

  const existing = await storedReview(admin, userId, weekEnd);
  if (existing?.decision) return existing;
  const review = weeklyTdeeReview(await loadReviewRows(admin, userId, weekEnd), weekEnd, timezone);
  if (!review) return existing;
  // An answer given meanwhile stays, and so does a row that another call has just added.
  const { error } = existing
    ? await admin.from('tdee_reviews').update(review).eq('id', existing.id).is('decision', null)
    : await admin.from('tdee_reviews').upsert({ user_id: userId, ...review }, { onConflict: 'user_id,review_date', ignoreDuplicates: true });
  if (error) throw error;
  return await storedReview(admin, userId, weekEnd);
}

/**
 * The weekly meeting is open and there is food to talk about: tell the user. Not in rest mode, where
 * the app asks for nothing (COA-09). True = the invitation is in the inbox.
 */
async function inviteToMeeting(admin: Db, userId: string, today: string, time: string, dryRun: boolean): Promise<boolean> {
  try {
    const monday = addDays(today, -6);
    const [goals, done, food, rest] = await Promise.all([
      admin.from('goals').select('goal_type, effective_from, created_at').eq('user_id', userId),
      admin.from('weekly_meetings').select('week_start').eq('user_id', userId).eq('week_start', monday),
      admin.from('meal_entries').select('id, meal_items!inner(id)').eq('user_id', userId)
        .gte('local_date', monday).lte('local_date', today).limit(1),
      admin.from('rest_periods').select('id').eq('user_id', userId).lte('start_date', today).gte('end_date', today).limit(1),
    ]);
    if (isMissingTable(done.error)) return false;
    const failed = [goals, done, food, rest].find((r) => r.error);
    if (failed) throw failed.error;
    const week = meetingDue({
      today,
      nowMin: minutesOfDay(time),
      planStart: planStart((goals.data ?? []).map((g) => ({ goalType: g.goal_type, effectiveFrom: g.effective_from, createdAt: g.created_at })), today),
      doneWeeks: (done.data ?? []).map((m) => m.week_start),
    });
    if (!week || (food.data ?? []).length === 0 || (rest.data ?? []).length > 0) return false;
    if (dryRun) return true;
    const sent = await insertNotifications(admin, userId, [{
      kind: 'weekly_meeting',
      params: {},
      link: '/plan/meeting',
      dedupeKey: `weekly_meeting:${week.weekStart}`,
    }]);
    return sent > 0;
  } catch (err) {
    console.error('weekly-review: no meeting invitation', userId, today, err instanceof Error ? err.message : JSON.stringify(err));
    return false;
  }
}

serve(async (req) => {
  const body = await readJson(req, BodySchema);
  const now = body.now ? new Date(body.now) : new Date();

  // ---------------------------------------------------------------- user mode
  if (!(await isServiceCaller(req))) {
    const { user, client } = await requireUser(req);
    if (body.action === 'review') return json({ tdee_review: await reviewOnRequest(user.id, body.week_end) });

    const { data: profile } = await client.from('profiles').select('timezone').eq('user_id', user.id).maybeSingle();
    const lastClosed = addDays(localDateOf(now, profile?.timezone ?? DEFAULT_TIME_ZONE), -1);
    const [summary, review] = await Promise.all([
      weeklySummary(client, user.id, lastClosed),
      client.from('tdee_reviews').select('*').eq('user_id', user.id).order('review_date', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (review.error) throw review.error;
    return json({ summary, tdee_review: review.data });
  }

  // ---------------------------------------------------------------- cron mode
  const admin = createAdminClient();
  const { data: profiles, error } = await admin.from('profiles').select('user_id, timezone')
    .not('onboarding_completed_at', 'is', null);
  if (error) throw error;

  const results: (Outcome & { meeting: boolean })[] = [];
  for (const p of profiles) {
    const today = localDateOf(now, p.timezone);
    const time = localTimeOf(now, p.timezone);
    if (isoWeekday(today) !== 7 || time < '20:00') continue;
    const outcome = await reviewUser(admin, { userId: p.user_id, timezone: p.timezone }, today, body.dry_run);
    const fresh = 'review' in outcome; // stored just now
    const proposed = fresh ? outcome.review.status === 'proposed' : outcome.status === 'already_reviewed' && outcome.proposed;
    // One Sunday, one message. The later runs of the evening do not invite again: the user may have
    // deleted the notification.
    const meeting = outcome.status !== 'error' && !proposed && (fresh || time < '21:00')
      && await inviteToMeeting(admin, p.user_id, today, time, body.dry_run);
    results.push({ ...outcome, meeting });
  }
  return json({ processed: results.length, dry_run: body.dry_run, results });
});
