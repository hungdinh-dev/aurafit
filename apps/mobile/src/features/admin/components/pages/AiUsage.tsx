import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/ui';

import { useAdminAiUsage, type AdminAiUsage, type AdminRange } from '../../insights';
import { canOpenPage } from '../../roles';
import { aiKind, aiStatus, errorRate, formatDay, formatDuration, formatPercent, formatUsd } from '../../stats';
import { Pill, useAdminAccess, useAdminFormat } from '../common';
import { AdminDataPage, DataSection, DataTable, DayBars, RangeControl, StatTiles, useAdminPageOpen } from '../data';
import { useAdminWide } from '../frame';
import { WideColumns } from '../wide';

/** /admin/ai (ADM-12): AI calls, cost estimate, latency and recent errors. */
export function AiUsage() {
  const { t } = useTranslation('adminStats');
  const open = useAdminPageOpen('ai');
  const [days, setDays] = useState<AdminRange>(30);
  const query = useAdminAiUsage(days, open);
  return (
    <AdminDataPage
      page="ai"
      group={t('groups.operations')}
      title={t('pages.ai')}
      query={query}
      updatedAt={query.data?.generated_at}
      controls={<RangeControl value={days} onChange={setDays} />}>
      {() => (query.data ? <Content data={query.data} /> : null)}
    </AdminDataPage>
  );
}

function Content({ data }: { data: AdminAiUsage }) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const wide = useAdminWide();
  const router = useRouter();
  const access = useAdminAccess();
  const locale = fmt.language === 'vi' ? 'vi-VN' : 'en-US';
  const { totals, today, month, by_day: byDay } = data;
  const rate = errorRate(totals.errors, totals.calls);
  const feedbackAllowed = access.state === 'ok' && canOpenPage(access.role, 'feedback');
  const duration = (ms: number | null) => formatDuration(ms, locale) ?? t('page.noData');
  const kindName = (kind: string) => {
    const known = aiKind(kind);
    return known ? t(`ai.kindName.${known}`) : kind;
  };
  const range = { from: formatDay(data.from, locale), to: formatDay(data.to, locale) };

  const callsChart = (
    <DataSection title={t('ai.callsByDay')}>
      <DayBars
        days={byDay.map((d) => ({ date: d.date, value: d.calls }))}
        accessibilityLabel={t('ai.chartA11y', {
          ...range,
          title: t('ai.callsByDay'),
          max: fmt.number(Math.max(0, ...byDay.map((d) => d.calls))),
        })}
        empty={t('ai.chartEmpty')}
      />
    </DataSection>
  );
  const costChart = byDay.some((d) => d.cost_usd > 0) ? (
    <DataSection title={t('ai.costByDay')} note={t('ai.costNote')}>
      <DayBars
        days={byDay.map((d) => ({ date: d.date, value: d.cost_usd }))}
        format={(value) => formatUsd(value, locale)}
        accessibilityLabel={t('ai.chartA11y', {
          ...range,
          title: t('ai.costByDay'),
          max: formatUsd(Math.max(0, ...byDay.map((d) => d.cost_usd)), locale),
        })}
        empty={t('ai.chartEmpty')}
      />
    </DataSection>
  ) : null;

  // The RPC rows have no id.
  const recent = data.recent.map((row, index) => ({ ...row, key: `${row.at}-${index}` }));
  const statusPill = (status: string) => {
    const { key, tone } = aiStatus(status);
    return <Pill tone={tone} label={key ? t(`ai.status.${key}`) : status} />;
  };

  return (
    <>
      <StatTiles
        tiles={[
          { label: t('ai.calls'), value: fmt.number(totals.calls) },
          { label: t('ai.cost'), value: formatUsd(totals.cost_usd, locale), note: t('ai.estimate') },
          { label: t('ai.monthCost'), value: formatUsd(month.cost_usd, locale), note: t('ai.estimate') },
          {
            label: t('ai.errorRate'),
            value: rate === null ? t('page.noData') : formatPercent(rate, locale),
            note: t('ai.errorNote', { errors: fmt.number(totals.errors), quota: fmt.number(totals.quota_exceeded) }),
            tone: totals.errors > 0 ? 'danger' : 'normal',
          },
          { label: t('ai.p95'), value: duration(totals.p95_ms), note: t('ai.p50', { value: duration(totals.p50_ms) }) },
          {
            label: t('ai.wrong'),
            value: fmt.number(data.wrong_reports),
            note: t('ai.wrongNote'),
            onPress: feedbackAllowed ? () => router.push('/admin/feedback') : undefined,
          },
        ]}
      />
      <Text variant="footnote" color="secondary">
        {t('ai.todayLine', {
          calls: fmt.number(today.calls),
          errors: fmt.number(today.errors),
          cost: formatUsd(today.cost_usd, locale),
        })}
      </Text>
      {wide && costChart ? (
        <WideColumns left={callsChart} right={costChart} />
      ) : (
        <>
          {callsChart}
          {costChart}
        </>
      )}
      <DataTable
        title={t('ai.byKind')}
        note={t('ai.costNote')}
        rows={data.by_kind}
        rowKey={(row) => `${row.kind}-${row.model}`}
        columns={[
          { key: 'kind', label: t('ai.kind'), flex: 1.4, render: (row) => kindName(row.kind) },
          { key: 'model', under: 'kind', label: t('ai.model'), flex: 1.6, render: (row) => row.model },
          { key: 'calls', label: t('ai.calls'), width: 80, align: 'right', render: (row) => fmt.number(row.calls) },
          { key: 'errors', label: t('ai.errors'), width: 64, align: 'right', render: (row) => fmt.number(row.errors) },
          { key: 'quota', label: t('ai.quota'), width: 80, align: 'right', render: (row) => fmt.number(row.quota_exceeded) },
          { key: 'in', label: t('ai.tokensIn'), width: 96, align: 'right', render: (row) => fmt.number(row.input_tokens) },
          { key: 'out', label: t('ai.tokensOut'), width: 96, align: 'right', render: (row) => fmt.number(row.output_tokens) },
          { key: 'cost', label: t('ai.costColumn'), width: 90, align: 'right', render: (row) => formatUsd(row.cost_usd, locale) },
          { key: 'p95', label: t('ai.p95Column'), width: 80, align: 'right', render: (row) => duration(row.p95_ms) },
        ]}
        phone={(row) => ({
          title: kindName(row.kind),
          subtitle: [
            row.model,
            t('ai.phoneKind', {
              calls: fmt.number(row.calls),
              errors: fmt.number(row.errors),
              quota: fmt.number(row.quota_exceeded),
            }),
            t('ai.phoneTokens', {
              input: fmt.number(row.input_tokens),
              output: fmt.number(row.output_tokens),
              p95: duration(row.p95_ms),
            }),
          ].join('\n'),
          value: formatUsd(row.cost_usd, locale),
        })}
        empty={t('ai.chartEmpty')}
      />
      <DataTable
        title={t('ai.recent')}
        note={t('ai.recentNote')}
        rows={recent}
        rowKey={(row) => row.key}
        columns={[
          { key: 'at', label: t('ai.time'), width: 140, render: (row) => fmt.dateTime(row.at) },
          { key: 'kind', label: t('ai.kind'), flex: 1, render: (row) => kindName(row.kind) },
          { key: 'model', under: 'kind', label: t('ai.model'), flex: 1.2, render: (row) => row.model },
          { key: 'status', label: t('ai.result'), width: 110, render: (row) => statusPill(row.status) },
          { key: 'error', label: t('ai.errorText'), flex: 2, render: (row) => row.error ?? t('page.noData') },
          { key: 'latency', label: t('ai.latency'), width: 90, align: 'right', render: (row) => duration(row.latency_ms) },
          { key: 'user', label: t('ai.user'), width: 90, render: (row) => row.user_code },
        ]}
        phone={(row) => ({
          title: kindName(row.kind),
          subtitle: [
            `${fmt.dateTime(row.at)} · ${row.user_code}`,
            `${row.model} · ${duration(row.latency_ms)}`,
            row.error ?? t('page.noData'),
          ].join('\n'),
          trailing: statusPill(row.status),
        })}
        empty={t('ai.recentEmpty')}
      />
    </>
  );
}
