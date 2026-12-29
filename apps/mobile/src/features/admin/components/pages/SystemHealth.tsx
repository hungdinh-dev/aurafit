import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ProgressBar, Text, spacing } from '@/ui';

import { useAdminSystemHealth, type AdminSystemHealth } from '../../insights';
import {
  DATABASE_QUOTA_BYTES,
  STORAGE_QUOTA_BYTES,
  cronProblem,
  formatBytes,
  formatDay,
  formatDuration,
  formatPercent,
  healthIssues,
  type CronJob,
  type HealthIssue,
} from '../../stats';
import { Notice, Pill, useAdminFormat } from '../common';
import { AdminDataPage, DataSection, DataTable, useAdminPageOpen } from '../data';
import { useAdminWide } from '../frame';
import { WideColumns } from '../wide';

/** /admin/system (ADM-17): cron jobs, Edge Function answers, queues, capacity and app errors. */
export function SystemHealth() {
  const { t } = useTranslation('adminStats');
  const open = useAdminPageOpen('system');
  const query = useAdminSystemHealth(open);
  return (
    <AdminDataPage
      page="system"
      group={t('groups.operations')}
      title={t('pages.system')}
      query={query}
      updatedAt={query.data?.generated_at}>
      {() => (query.data ? <Content data={query.data} /> : null)}
    </AdminDataPage>
  );
}

function useLocale() {
  return useAdminFormat().language === 'vi' ? 'vi-VN' : 'en-US';
}

function Content({ data }: { data: AdminSystemHealth }) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const locale = useLocale();
  const wide = useAdminWide();
  const { http, close_day: closeDay, push, deletions, app_errors: appErrors } = data;
  const none = t('page.noData');
  const when = (iso: string | null) => (iso ? fmt.dateTime(iso) : none);

  const pair = (left: React.ReactNode, right: React.ReactNode) =>
    wide ? (
      <WideColumns left={left} right={right} />
    ) : (
      <>
        {left}
        {right}
      </>
    );

  return (
    <>
      <Verdict data={data} />
      <CronTable jobs={data.cron} now={data.generated_at} />
      {pair(
        <DataSection title={t('system.http')} note={t('system.httpNote')}>
          {http ? (
            <Facts
              rows={[
                [t('system.httpOk'), fmt.number(http.ok)],
                [t('system.httpFailedLabel'), fmt.number(http.failed)],
                [t('system.since'), when(http.since)],
                ...(http.last_failed_at
                  ? [
                      [
                        t('system.lastFailed'),
                        [fmt.dateTime(http.last_failed_at), http.last_failed_status].filter((v) => v !== null).join(' · '),
                      ] as const,
                    ]
                  : []),
              ]}
            />
          ) : (
            <Text variant="subheadline" color="secondary">
              {none}
            </Text>
          )}
        </DataSection>,
        <DataSection title={t('system.closeDay')} note={t('system.closeDayNote')}>
          <Facts
            rows={[
              [t('system.accounts'), fmt.number(closeDay.accounts)],
              [t('system.behind'), fmt.number(closeDay.behind)],
              [t('system.oldestClosed'), closeDay.oldest_closed ? formatDay(closeDay.oldest_closed, locale) : none],
            ]}
          />
        </DataSection>,
      )}
      {pair(
        <DataSection title={t('system.push')} note={t('system.pushNote')}>
          <Facts
            rows={[
              [t('system.devices'), fmt.number(push.devices)],
              [t('system.waiting'), fmt.number(push.waiting)],
              ...(push.oldest_waiting_at
                ? [[t('system.oldestWaiting'), fmt.dateTime(push.oldest_waiting_at)] as const]
                : []),
              [t('system.sent'), fmt.number(push.sent_24h)],
              [t('system.skipped'), fmt.number(push.skipped_24h)],
              [t('system.scheduled'), fmt.number(push.scheduled)],
            ]}
          />
        </DataSection>,
        <>
          <DataSection title={t('system.deletions')}>
            <Facts
              rows={[
                [t('system.deletionsScheduled'), fmt.number(deletions.scheduled)],
                [t('system.nextAt'), when(deletions.next_at)],
                [t('system.withError'), fmt.number(deletions.with_error)],
              ]}
            />
          </DataSection>
          <DataSection title={t('system.capacity')} note={t('system.capacityNote')}>
            <View style={styles.list}>
              <Quota label={t('system.database')} used={data.database.size_bytes} quota={DATABASE_QUOTA_BYTES} />
              <Quota label={t('system.storage')} used={data.storage.size_bytes} quota={STORAGE_QUOTA_BYTES} />
              <Facts rows={[[t('system.files'), fmt.number(data.storage.files)]]} />
            </View>
          </DataSection>
        </>,
      )}
      <DataTable
        title={t('system.errors')}
        note={t('system.errorsNote', { count: appErrors.consenting })}
        rows={appErrors.items}
        rowKey={(row) => `${row.screen}-${row.detail ?? ''}`}
        columns={[
          { key: 'screen', label: t('system.screen'), flex: 1, render: (row) => row.screen },
          { key: 'detail', label: t('system.detail'), flex: 2, render: (row) => row.detail ?? none },
          { key: 'count', label: t('system.count'), width: 80, align: 'right', render: (row) => fmt.number(row.count) },
          { key: 'users', label: t('system.users'), width: 70, align: 'right', render: (row) => fmt.number(row.users) },
          { key: 'last', label: t('system.lastAt'), width: 140, render: (row) => fmt.dateTime(row.last_at) },
          { key: 'version', label: t('system.version'), width: 110, render: (row) => row.app_version ?? none },
        ]}
        phone={(row) => ({
          title: row.screen,
          subtitle: [
            row.detail ?? none,
            t('system.phoneError', { count: fmt.number(row.count), users: fmt.number(row.users) }),
            [fmt.dateTime(row.last_at), row.app_version].filter(Boolean).join(' · '),
          ].join('\n'),
        })}
        empty={t('system.errorsEmpty')}
      />
    </>
  );
}

function Verdict({ data }: { data: AdminSystemHealth }) {
  const { t } = useTranslation('adminStats');
  const locale = useLocale();
  const issues = healthIssues(data);
  const sentence = (issue: HealthIssue) => {
    if ('job' in issue) return t(`system.issue.${issue.code}`, { job: issue.job });
    if ('ratio' in issue) return t(`system.issue.${issue.code}`, { value: formatPercent(issue.ratio, locale) });
    return t(`system.issue.${issue.code}`, { count: issue.count });
  };
  return (
    <View style={styles.verdict}>
      {issues.length === 0 ? (
        <Notice symbol="checkmark.circle.fill" title={t('system.allGood')} text={t('system.allGoodText')} />
      ) : (
        <Notice
          tone="warning"
          title={t('system.attention', { count: issues.length })}
          text={issues.map(sentence).join('\n')}
        />
      )}
      <Text variant="footnote" color="secondary">
        {t('system.rule')}
      </Text>
    </View>
  );
}

function CronTable({ jobs, now }: { jobs: readonly CronJob[]; now: string }) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const locale = useLocale();
  const none = t('page.noData');
  const when = (job: CronJob) => (job.last_run_at ? fmt.dateTime(job.last_run_at) : none);
  const duration = (job: CronJob) => formatDuration(job.last_duration_ms, locale) ?? none;
  const result = (job: CronJob) => {
    const problem = cronProblem(job, now);
    if (problem === 'inactive') return <Pill tone="warning" label={t('system.off')} />;
    if (problem === 'stale') return <Pill tone="warning" label={t('system.late')} />;
    const status = job.last_status;
    if (status === null) return <Pill label={none} />;
    if (status === 'failed') return <Pill tone="danger" label={t('system.status.failed')} />;
    if (status === 'succeeded') return <Pill tone="accent" label={t('system.status.succeeded')} />;
    return <Pill label={status === 'running' ? t('system.status.running') : status} />;
  };
  return (
    <DataTable
      title={t('system.cron')}
      rows={jobs}
      rowKey={(job) => job.job}
      columns={[
        {
          key: 'job',
          label: t('system.job'),
          flex: 2,
          render: (job) => (
            <View>
              <Text variant="footnote" weight="600">
                {job.job}
              </Text>
              {job.last_error ? (
                <Text variant="caption" color="destructive">
                  {job.last_error}
                </Text>
              ) : null}
            </View>
          ),
        },
        { key: 'schedule', label: t('system.schedule'), width: 110, render: (job) => job.schedule },
        { key: 'last', label: t('system.lastRun'), width: 140, render: when },
        { key: 'result', label: t('system.result'), width: 110, render: result },
        { key: 'duration', label: t('system.duration'), width: 90, align: 'right', render: duration },
        {
          key: 'day',
          label: t('system.day'),
          width: 110,
          align: 'right',
          render: (job) => `${fmt.number(job.runs_24h)} / ${fmt.number(job.failed_24h)}`,
        },
      ]}
      phone={(job) => ({
        title: job.job,
        subtitle: [
          `${job.schedule} · ${when(job)} · ${duration(job)}`,
          t('system.phoneDay', { runs: fmt.number(job.runs_24h), failed: fmt.number(job.failed_24h) }),
          job.last_error,
        ]
          .filter(Boolean)
          .join('\n'),
        trailing: result(job),
      })}
      empty={t('system.cronEmpty')}
    />
  );
}

/** Label on the left, value on the right. */
function Facts({ rows }: { rows: readonly (readonly [label: string, value: string])[] }) {
  return (
    <View style={styles.facts}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.fact}>
          <Text variant="subheadline" color="secondary" style={styles.flex}>
            {label}
          </Text>
          <Text variant="subheadline" weight="600" align="right">
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Quota({ label, used, quota }: { label: string; used: number; quota: number }) {
  const { t } = useTranslation('adminStats');
  const locale = useLocale();
  const ratio = used / quota;
  const text = t('system.usage', {
    used: formatBytes(used, locale),
    quota: formatBytes(quota, locale),
    percent: formatPercent(ratio, locale),
  });
  return (
    <View style={styles.quota}>
      <View style={styles.fact}>
        <Text variant="subheadline" style={styles.flex}>
          {label}
        </Text>
        <Text variant="footnote" color="secondary">
          {text}
        </Text>
      </View>
      <ProgressBar progress={Math.min(1, ratio)} accessibilityLabel={`${label}: ${text}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  verdict: { gap: spacing.sm },
  list: { gap: spacing.md },
  facts: { gap: spacing.sm },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  quota: { gap: 6 },
});
