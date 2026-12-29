/**
 * Pure shaping for the admin number pages (ADM-02 overview, ADM-12 AI, ADM-17 system health):
 * health verdict, money / duration / size formatting, source order and known labels.
 */
import { notifications } from '@aurafit/core';

import type { AdminOverview, AdminSystemHealth } from './insights';
import type { AdminPage } from './roles';

const MINUTE = 60_000;

// ---------------------------------------------------------------------------------------------
// Overview

export type TodoKey = keyof AdminOverview['todo'];

/** Page that answers each to-do, in the order they are listed. */
const TODO_PAGES: readonly { key: TodoKey; page: AdminPage; href: '/admin/feedback' | '/admin/system' | '/admin/users' }[] = [
  { key: 'feedback_open', page: 'feedback', href: '/admin/feedback' },
  { key: 'cron_failed_24h', page: 'system', href: '/admin/system' },
  { key: 'app_errors_7d', page: 'system', href: '/admin/system' },
  { key: 'deletions_scheduled', page: 'users', href: '/admin/users' },
];

/** Rows with something to handle. A count the server could not read stays in the list as unknown (null). */
export function todoRows(todo: AdminOverview['todo']) {
  return TODO_PAGES.map((row) => ({ ...row, count: todo[row.key] as number | null })).filter(
    (row) => row.count === null || row.count > 0,
  );
}

export type MealSource = keyof AdminOverview['meals']['by_source'];
const MEAL_SOURCES: readonly MealSource[] = ['photo', 'text', 'library', 'recent', 'barcode'];

/** Largest first; equal counts keep the fixed order. */
export function sortSources(bySource: AdminOverview['meals']['by_source']): { source: MealSource; value: number }[] {
  return MEAL_SOURCES.map((source) => ({ source, value: bySource[source] })).sort((a, b) => b.value - a.value);
}

// ---------------------------------------------------------------------------------------------
// Formatting

/** A calendar day "2026-11-30" (already the Vietnam day) without time zone shifts. */
export function formatDay(day: string, locale: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(date);
}

/** US dollars. Below one cent keeps four decimals (more when even that would read as 0). */
export function formatUsd(value: number, locale: string): string {
  const options: Intl.NumberFormatOptions =
    value === 0
      ? { maximumFractionDigits: 0 }
      : Math.abs(value) < 0.0001
        ? { maximumSignificantDigits: 2 }
        : Math.abs(value) < 0.01
          ? { minimumFractionDigits: 4, maximumFractionDigits: 4 }
          : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return `$${new Intl.NumberFormat(locale, options).format(value)}`;
}

/** "850 ms", "2,4 s", "2 min 14 s"; null when unknown. */
export function formatDuration(ms: number | null, locale: string): string | null {
  if (ms === null) return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < MINUTE) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms / 1000)} s`;
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** Decimal units, so a quota warning comes early rather than late. */
export function formatBytes(bytes: number, locale: string): string {
  const [size, unit] = bytes >= 1e9 ? [bytes / 1e9, 'GB'] : [bytes / 1e6, 'MB'];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size)} ${unit}`;
}

export function formatPercent(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(ratio);
}

/** Share of failed calls; null without calls (unknown, not 0 %). */
export function errorRate(errors: number, calls: number): number | null {
  return calls > 0 ? errors / calls : null;
}

// ---------------------------------------------------------------------------------------------
// AI

export type KnownAiKind = 'mealImage' | 'mealText' | 'reanalyze';

/** `ai_requests.kind` (supabase/functions/_shared/ai/usage.ts). Unknown kinds are shown as sent. */
export function aiKind(kind: string): KnownAiKind | null {
  if (kind === 'meal_image' || kind === 'meal_photo') return 'mealImage';
  if (kind === 'meal_text') return 'mealText';
  return kind === 'reanalyze' ? 'reanalyze' : null;
}

export type KnownAiStatus = 'ok' | 'error' | 'quota_exceeded';

export function aiStatus(status: string): { key: KnownAiStatus | null; tone: 'accent' | 'neutral' | 'warning' | 'danger' } {
  if (status === 'error') return { key: 'error', tone: 'danger' };
  if (status === 'quota_exceeded') return { key: 'quota_exceeded', tone: 'warning' };
  return status === 'ok' ? { key: 'ok', tone: 'accent' } : { key: null, tone: 'neutral' };
}

// ---------------------------------------------------------------------------------------------
// System health. Every threshold here is the app's own rule, not a Supabase limit (except the quotas).

/** Supabase Free quotas: https://supabase.com/docs/guides/platform/billing-on-supabase */
export const DATABASE_QUOTA_BYTES = 500e6;
export const STORAGE_QUOTA_BYTES = 1e9;
export const QUOTA_WARN_RATIO = 0.8;
/** Quiet hours keep a push waiting until morning; send-push drops it past the max age, so only older rows are stuck. */
export const PUSH_STUCK_MS = notifications.PUSH_MAX_AGE_MS + 10 * MINUTE;

/** Schedules whose gap between runs is known (cron blocks in supabase/migrations). Others are not judged. */
const CRON_INTERVALS: Record<string, number> = {
  '* * * * *': MINUTE,
  '*/15 * * * *': 15 * MINUTE,
  '5 * * * *': 60 * MINUTE,
  '20 20 * * *': 24 * 60 * MINUTE,
  '40 20 * * *': 24 * 60 * MINUTE,
};

/** Jobs that must exist (supabase/migrations, supabase/README.md): a rebuild can leave one unscheduled. */
export const EXPECTED_CRON_JOBS = [
  'close-day-hourly',
  'weekly-review-hourly-sunday',
  'send-push-minutely',
  'send-reminders-quarter-hourly',
  'delete-account-purge-daily',
  'auth-events-cleanup-daily',
] as const;

export type CronJob = AdminSystemHealth['cron'][number];
export type CronProblem = 'inactive' | 'failed' | 'stale';

/** The worst thing wrong with one job, or null. */
export function cronProblem(job: CronJob, now: string): CronProblem | null {
  if (!job.active) return 'inactive';
  if (job.failed_24h > 0 || job.last_status === 'failed') return 'failed';
  const interval = CRON_INTERVALS[job.schedule];
  if (interval === undefined || job.last_run_at === null) return null;
  return Date.parse(now) - Date.parse(job.last_run_at) > 2 * interval ? 'stale' : null;
}

export type HealthIssue =
  | { code: 'cronInactive' | 'cronFailed' | 'cronStale' | 'cronMissing'; job: string }
  | { code: 'httpFailed' | 'closeBehind' | 'pushStuck' | 'deletionError'; count: number }
  | { code: 'databaseFull' | 'storageFull'; ratio: number };

const CRON_CODES = { inactive: 'cronInactive', failed: 'cronFailed', stale: 'cronStale' } as const;

/** Everything on the health page that needs a look; empty = all good. */
export function healthIssues(health: AdminSystemHealth): HealthIssue[] {
  const now = health.generated_at;
  const issues: HealthIssue[] = [];
  for (const job of health.cron) {
    const problem = cronProblem(job, now);
    if (problem) issues.push({ code: CRON_CODES[problem], job: job.job });
  }
  // An empty list means there is no cron data to judge (local database), not that every job is gone.
  if (health.cron.length > 0) {
    for (const name of EXPECTED_CRON_JOBS) {
      if (!health.cron.some((job) => job.job === name)) issues.push({ code: 'cronMissing', job: name });
    }
  }
  if (health.http && health.http.failed > 0) issues.push({ code: 'httpFailed', count: health.http.failed });
  if (health.close_day.behind > 0) issues.push({ code: 'closeBehind', count: health.close_day.behind });
  const { waiting, oldest_waiting_at: oldest } = health.push;
  if (waiting > 0 && oldest !== null && Date.parse(now) - Date.parse(oldest) > PUSH_STUCK_MS) {
    issues.push({ code: 'pushStuck', count: waiting });
  }
  if (health.deletions.with_error > 0) issues.push({ code: 'deletionError', count: health.deletions.with_error });
  const database = health.database.size_bytes / DATABASE_QUOTA_BYTES;
  if (database >= QUOTA_WARN_RATIO) issues.push({ code: 'databaseFull', ratio: database });
  const storage = health.storage.size_bytes / STORAGE_QUOTA_BYTES;
  if (storage >= QUOTA_WARN_RATIO) issues.push({ code: 'storageFull', ratio: storage });
  return issues;
}
