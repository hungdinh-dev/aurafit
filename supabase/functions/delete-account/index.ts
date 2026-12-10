// POST /functions/v1/delete-account  – "Xoá tài khoản" with a 30-day grace period (ACC-06, screen 58).
//
// 1. User JWT, body { "confirm": "DELETE" } → schedules the deletion:
//    - any earlier pending request is superseded, a new public.account_deletions row is written
//      (scheduled_for = now + ACCOUNT_DELETION_GRACE_DAYS, default 30);
//    - every session of the user is revoked ("signed out on all devices"). Access tokens already
//      issued stay valid until they expire (jwt_expiry, 1 hour).
//    Signing in again before scheduled_for restores the account: public.record_sign_in marks the
//    row cancelled, and the purge below re-checks auth.users.last_sign_in_at anyway.
//    Answer: { status: "scheduled", requested_at, scheduled_for, grace_days }.
//
// 2. Service caller (pg_cron with the Vault cron_secret, CRON_SECRET or the service role key),
//    body { "source": "cron", "limit"?, "dry_run"? } → purges due requests: removes the user's
//    Storage objects (meal-photos/<uid>/, task-photos/<uid>/), then auth.admin.deleteUser – every
//    user table goes with it through ON DELETE CASCADE. The account_deletions row is kept
//    (status completed) as the record of the erasure; it holds no personal data besides the id.
//
// verify_jwt = false in config.toml because of (2); (1) verifies the user JWT itself through
// requireUser (Supabase Auth getUser), the same pattern as close-day / weekly-review.
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { envInt } from '../_shared/env.ts';
import { HttpError, json, readJson, serve } from '../_shared/http.ts';
import { createAdminClient, isServiceCaller, requireUser } from '../_shared/supabase.ts';
import { chunks, listFolder, USER_BUCKETS } from '../export-data/storage.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const UserBodySchema = z.object({ confirm: z.literal('DELETE') });

const CronBodySchema = z.object({
  source: z.string().max(40).optional(),
  limit: z.number().int().min(1).max(200).optional().default(25),
  dry_run: z.boolean().optional().default(false),
});

type DeletionRow = { id: string; user_id: string; requested_at: string; scheduled_for: string };
type PurgeOutcome = { id: string; status: 'completed' | 'cancelled' | 'dry_run' | 'error' };

/** account_deletions is newer than the generated @aurafit/db types. */
const adminDb = (): SupabaseClient => createAdminClient() as unknown as SupabaseClient;

function graceDays(): number {
  return Math.min(Math.max(envInt('ACCOUNT_DELETION_GRACE_DAYS', 30), 0), 90);
}

function bearer(req: Request): string {
  const header = req.headers.get('Authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
}

async function schedule(req: Request): Promise<Response> {
  const { user } = await requireUser(req);
  await readJson(req, UserBodySchema);
  const admin = adminDb();
  const now = new Date();
  const days = graceDays();

  // A new request restarts the clock (an older one may already be outdated by a later sign-in).
  const superseded = await admin
    .from('account_deletions')
    .update({ status: 'cancelled', cancelled_at: now.toISOString() })
    .eq('user_id', user.id)
    .eq('status', 'scheduled');
  if (superseded.error) throw superseded.error;

  const { data: row, error } = await admin
    .from('account_deletions')
    .insert({
      user_id: user.id,
      requested_at: now.toISOString(),
      scheduled_for: new Date(now.getTime() + days * DAY_MS).toISOString(),
    })
    .select('id, requested_at, scheduled_for')
    .single();
  if (error || !row) {
    console.error('delete-account: insert failed', error?.code, error?.message);
    throw new HttpError(500, 'schedule_failed', 'Could not schedule the deletion, please try again');
  }

  // Sign out everywhere (revokes every refresh token of the user).
  const { error: signOutError } = await admin.auth.admin.signOut(bearer(req), 'global');
  if (signOutError) console.error('delete-account: global sign-out failed', signOutError.message);

  return json({
    status: 'scheduled',
    requested_at: row.requested_at,
    scheduled_for: row.scheduled_for,
    grace_days: days,
  });
}

async function removeUserFiles(admin: SupabaseClient, userId: string): Promise<void> {
  for (const bucket of USER_BUCKETS) {
    const files = await listFolder(admin, bucket, userId);
    for (const part of chunks(files, 100)) {
      const { error } = await admin.storage.from(bucket).remove(part.map((f) => f.path));
      if (error) throw error;
    }
  }
}

async function purgeOne(admin: SupabaseClient, row: DeletionRow, dryRun: boolean): Promise<PurgeOutcome> {
  const mark = (patch: Record<string, unknown>) => admin.from('account_deletions').update(patch).eq('id', row.id);
  try {
    const { data, error } = await admin.auth.admin.getUserById(row.user_id);
    const notFound = !!error && (error.status === 404 || /not.?found/i.test(error.message));
    if (error && !notFound) throw error;
    const user = notFound ? null : (data?.user ?? null);

    // Signed in again during the grace period → the account was restored.
    if (user?.last_sign_in_at && Date.parse(user.last_sign_in_at) > Date.parse(row.requested_at)) {
      if (!dryRun) await mark({ status: 'cancelled', cancelled_at: new Date().toISOString() });
      return { id: row.id, status: 'cancelled' };
    }
    if (dryRun) return { id: row.id, status: 'dry_run' };

    if (user) {
      await removeUserFiles(admin, row.user_id);
      const { error: deleteError } = await admin.auth.admin.deleteUser(row.user_id);
      if (deleteError) throw deleteError;
    }
    const { error: markError } = await mark({
      status: 'completed',
      completed_at: new Date().toISOString(),
      last_error: null,
    });
    if (markError) throw markError;
    return { id: row.id, status: 'completed' };
  } catch (err) {
    // Stays 'scheduled': the next run retries.
    const message = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('delete-account: purge failed', row.id, message);
    await mark({ last_error: message.slice(0, 500) });
    return { id: row.id, status: 'error' };
  }
}

async function purgeDue(req: Request): Promise<Response> {
  const body = await readJson(req, CronBodySchema);
  const admin = adminDb();
  const { data, error } = await admin
    .from('account_deletions')
    .select('id, user_id, requested_at, scheduled_for')
    .eq('status', 'scheduled')
    .lte('scheduled_for', new Date().toISOString())
    .order('scheduled_for', { ascending: true })
    .limit(body.limit);
  if (error) throw error;

  const results: PurgeOutcome[] = [];
  for (const row of (data ?? []) as DeletionRow[]) results.push(await purgeOne(admin, row, body.dry_run));
  const count = (status: PurgeOutcome['status']) => results.filter((r) => r.status === status).length;
  return json({
    processed: results.length,
    completed: count('completed'),
    cancelled: count('cancelled'),
    errors: count('error'),
    dry_run: body.dry_run,
    results,
  });
}

serve(async (req) => ((await isServiceCaller(req)) ? purgeDue(req) : schedule(req)));
