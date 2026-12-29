import type { AdminSystemHealth } from '../insights';
import {
  aiKind,
  EXPECTED_CRON_JOBS,
  aiStatus,
  cronProblem,
  errorRate,
  formatBytes,
  formatDay,
  formatDuration,
  formatUsd,
  healthIssues,
  PUSH_STUCK_MS,
  sortSources,
  todoRows,
  type CronJob,
} from '../stats';

jest.mock('@/lib/supabase', () => ({ supabase: {}, assertSupabase: () => {}, isSupabaseConfigured: false }));

const NOW = '2026-12-29T10:00:00Z';
const ago = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();

const job = (over: Partial<CronJob> = {}): CronJob => ({
  job: 'send-push-minutely',
  schedule: '* * * * *',
  active: true,
  last_run_at: ago(1),
  last_status: 'succeeded',
  last_duration_ms: 20,
  runs_24h: 1440,
  failed_24h: 0,
  last_error: null,
  ...over,
});

const allJobs = (): CronJob[] => EXPECTED_CRON_JOBS.map((name) => job({ job: name }));

const health = (over: Partial<AdminSystemHealth> = {}): AdminSystemHealth => ({
  generated_at: NOW,
  cron: allJobs(),
  http: { since: ago(60), ok: 38, failed: 0, last_failed_at: null, last_failed_status: null },
  close_day: { accounts: 3, behind: 0, oldest_closed: '2026-12-28' },
  push: { devices: 1, waiting: 0, oldest_waiting_at: null, sent_24h: 4, skipped_24h: 2, scheduled: 0 },
  deletions: { scheduled: 0, next_at: null, with_error: 0 },
  database: { size_bytes: 59_635_379 },
  storage: { size_bytes: 2_910_532, files: 40 },
  app_errors: { consenting: 1, items: [] },
  ...over,
});

describe('cronProblem', () => {
  it('passes a job that ran on time', () => {
    expect(cronProblem(job(), NOW)).toBeNull();
  });

  it('reports a switched off job before anything else', () => {
    expect(cronProblem(job({ active: false, failed_24h: 3 }), NOW)).toBe('inactive');
  });

  it('reports a failure in 24 hours or on the last run', () => {
    expect(cronProblem(job({ failed_24h: 1 }), NOW)).toBe('failed');
    expect(cronProblem(job({ last_status: 'failed' }), NOW)).toBe('failed');
  });

  it('calls a job late after twice its interval', () => {
    expect(cronProblem(job({ last_run_at: ago(2) }), NOW)).toBeNull();
    expect(cronProblem(job({ last_run_at: ago(3) }), NOW)).toBe('stale');
    expect(cronProblem(job({ schedule: '20 20 * * *', last_run_at: ago(47 * 60) }), NOW)).toBeNull();
    expect(cronProblem(job({ schedule: '20 20 * * *', last_run_at: ago(49 * 60) }), NOW)).toBe('stale');
  });

  it('does not judge an unknown schedule or a job that never ran', () => {
    expect(cronProblem(job({ schedule: '15 * * * 0,1', last_run_at: ago(9999) }), NOW)).toBeNull();
    expect(cronProblem(job({ last_run_at: null, last_status: null }), NOW)).toBeNull();
  });
});

describe('healthIssues', () => {
  it('is empty when all is well, also without cron and http', () => {
    expect(healthIssues(health())).toEqual([]);
    expect(healthIssues(health({ cron: [], http: null }))).toEqual([]);
  });

  it('reports an expected job that is not scheduled, but judges nothing without cron data', () => {
    const cron = allJobs().filter((j) => j.job !== 'close-day-hourly');
    expect(healthIssues(health({ cron }))).toEqual([{ code: 'cronMissing', job: 'close-day-hourly' }]);
    expect(healthIssues(health({ cron: [] }))).toEqual([]);
  });

  it('lists every problem', () => {
    const issues = healthIssues(
      health({
        cron: allJobs().map((j) => (j.job === 'send-push-minutely' ? { ...j, failed_24h: 2 } : j)),
        http: { since: null, ok: 1, failed: 2, last_failed_at: NOW, last_failed_status: 500 },
        close_day: { accounts: 3, behind: 1, oldest_closed: '2026-12-20' },
        push: { devices: 1, waiting: 4, oldest_waiting_at: ago(PUSH_STUCK_MS / 60_000 + 1), sent_24h: 0, skipped_24h: 0, scheduled: 0 },
        deletions: { scheduled: 1, next_at: NOW, with_error: 1 },
        database: { size_bytes: 400e6 },
        storage: { size_bytes: 0.9e9, files: 1 },
      }),
    );
    expect(issues.map((i) => i.code)).toEqual([
      'cronFailed',
      'httpFailed',
      'closeBehind',
      'pushStuck',
      'deletionError',
      'databaseFull',
      'storageFull',
    ]);
  });

  it('leaves a push held over quiet hours alone until send-push would have dropped it', () => {
    const push = (minutes: number) => ({
      devices: 1,
      waiting: 4,
      oldest_waiting_at: ago(minutes),
      sent_24h: 0,
      skipped_24h: 0,
      scheduled: 0,
    });
    expect(healthIssues(health({ push: push(8 * 60) }))).toEqual([]);
    expect(healthIssues(health({ push: push(PUSH_STUCK_MS / 60_000) }))).toEqual([]);
    expect(healthIssues(health({ push: push(PUSH_STUCK_MS / 60_000 + 1) })).map((i) => i.code)).toEqual(['pushStuck']);
  });
});

describe('formatting', () => {
  it('keeps small amounts of money readable', () => {
    expect(formatUsd(0, 'en-US')).toBe('$0');
    expect(formatUsd(0.0012, 'en-US')).toBe('$0.0012');
    expect(formatUsd(0.000012, 'en-US')).toBe('$0.000012');
    expect(formatUsd(1.5, 'en-US')).toBe('$1.50');
    expect(formatUsd(0.0012, 'vi-VN')).toBe('$0,0012');
  });

  it('formats durations, sizes and days', () => {
    expect(formatDuration(null, 'en-US')).toBeNull();
    expect(formatDuration(850, 'en-US')).toBe('850 ms');
    expect(formatDuration(2400, 'en-US')).toBe('2.4 s');
    expect(formatDuration(134_000, 'en-US')).toBe('2 min 14 s');
    expect(formatBytes(59_635_379, 'en-US')).toBe('59.6 MB');
    expect(formatBytes(1.2e9, 'en-US')).toBe('1.2 GB');
    expect(formatDay('2026-11-30', 'vi-VN')).toBe('30/11/2026');
  });

  it('knows no error rate without calls', () => {
    expect(errorRate(0, 0)).toBeNull();
    expect(errorRate(1, 4)).toBe(0.25);
  });
});

describe('labels and order', () => {
  it('sorts meal sources high to low and keeps ties in order', () => {
    const rows = sortSources({ photo: 1, text: 3, library: 1, recent: 0, barcode: 0 });
    expect(rows.map((r) => r.source)).toEqual(['text', 'photo', 'library', 'recent', 'barcode']);
  });

  it('lists only the to-dos with something in them', () => {
    const rows = todoRows({ feedback_open: 2, deletions_scheduled: 0, cron_failed_24h: 1, app_errors_7d: 0 });
    expect(rows.map((r) => [r.page, r.count])).toEqual([
      ['feedback', 2],
      ['system', 1],
    ]);
  });

  it('keeps an unknown to-do as unknown, not as zero', () => {
    const rows = todoRows({ feedback_open: 0, deletions_scheduled: 0, cron_failed_24h: null, app_errors_7d: 0 });
    expect(rows.map((r) => [r.key, r.count])).toEqual([['cron_failed_24h', null]]);
  });

  it('labels the known AI kinds and statuses', () => {
    expect(aiKind('meal_image')).toBe('mealImage');
    expect(aiKind('meal_text')).toBe('mealText');
    expect(aiKind('coach_chat')).toBeNull();
    expect(aiStatus('quota_exceeded').tone).toBe('warning');
    expect(aiStatus('timeout')).toEqual({ key: null, tone: 'neutral' });
  });
});
