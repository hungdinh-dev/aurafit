import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GroupedList, ListRow, Text } from '@/ui';

import { useAdminOverview, type AdminOverview, type AdminRange } from '../../insights';
import { canOpenPage } from '../../roles';
import { formatDay, formatUsd, sortSources, todoRows } from '../../stats';
import { useAdminAccess, useAdminFormat } from '../common';
import {
  AdminDataPage,
  DataSection,
  DataTable,
  DayBars,
  RangeControl,
  ShareList,
  StatTiles,
  useAdminPageOpen,
} from '../data';
import { useAdminWide } from '../frame';
import { WideColumns } from '../wide';

/** /admin/overview (ADM-02): what to handle first, then how much the app is used. */
export function Overview() {
  const { t } = useTranslation('adminStats');
  const open = useAdminPageOpen('overview');
  const [days, setDays] = useState<AdminRange>(30);
  const query = useAdminOverview(days, open);
  return (
    <AdminDataPage
      page="overview"
      group={t('groups.overview')}
      title={t('pages.overview')}
      query={query}
      updatedAt={query.data?.generated_at}
      controls={<RangeControl value={days} onChange={setDays} />}>
      {() => (query.data ? <Content data={query.data} /> : null)}
    </AdminDataPage>
  );
}

function Content({ data }: { data: AdminOverview }) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const wide = useAdminWide();
  const locale = fmt.language === 'vi' ? 'vi-VN' : 'en-US';
  const { active, meals, ai, accounts, usage } = data;
  const perDay = meals.per_active_day;

  const chart = (title: string, key: 'users' | 'meals', note?: string) => (
    <DataSection title={title} note={note}>
      <DayBars
        days={active.by_day.map((d) => ({ date: d.date, value: d[key] }))}
        accessibilityLabel={t('overview.chartA11y', {
          title,
          from: formatDay(data.from, locale),
          to: formatDay(data.to, locale),
          max: fmt.number(Math.max(0, ...active.by_day.map((d) => d[key]))),
        })}
        empty={t('overview.chartEmpty')}
      />
    </DataSection>
  );
  const activeChart = chart(t('overview.activeByDay'), 'users', t('overview.activeByDayNote'));
  const mealChart = chart(t('overview.mealsByDay'), 'meals');

  return (
    <>
      <Todo todo={data.todo} />
      <StatTiles
        tiles={[
          { label: t('overview.today'), value: fmt.number(active.today) },
          { label: t('overview.week'), value: fmt.number(active.week) },
          {
            label: t('overview.accounts'),
            value: fmt.number(accounts.total),
            note: t('overview.accountsNew', { count: accounts.new }),
          },
          {
            label: t('overview.meals'),
            value: fmt.number(meals.total),
            note:
              perDay === null
                ? t('page.noData')
                : t('overview.mealsPerDay', {
                    value: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(perDay),
                  }),
          },
          {
            label: t('overview.aiCalls'),
            value: fmt.number(ai.calls),
            note: t('overview.aiNote', { cost: formatUsd(ai.cost_usd, locale), errors: fmt.number(ai.errors) }),
          },
        ]}
      />
      {wide ? (
        <WideColumns left={activeChart} right={mealChart} />
      ) : (
        <>
          {activeChart}
          {mealChart}
        </>
      )}
      <DataSection title={t('overview.sources')}>
        {meals.total > 0 ? (
          <ShareList
            items={sortSources(meals.by_source).map((s) => ({ label: t(`overview.source.${s.source}`), value: s.value }))}
          />
        ) : (
          <Text variant="subheadline" color="secondary">
            {t('overview.sourcesEmpty')}
          </Text>
        )}
      </DataSection>
      <DataTable
        title={t('overview.screens')}
        note={t('overview.screensNote', { count: usage.consenting })}
        rows={usage.screens}
        rowKey={(row) => row.name}
        columns={[
          { key: 'name', label: t('overview.screen'), flex: 1, render: (row) => row.name },
          { key: 'opens', label: t('overview.opens'), width: 120, align: 'right', render: (row) => fmt.number(row.opens) },
          { key: 'users', label: t('overview.users'), width: 120, align: 'right', render: (row) => fmt.number(row.users) },
        ]}
        phone={(row) => ({
          title: row.name,
          subtitle: t('overview.screenUsers', { count: row.users }),
          value: fmt.number(row.opens),
        })}
        empty={t('overview.screensEmpty')}
      />
      <Text variant="footnote" color="secondary">
        {t('overview.pageNote')}
      </Text>
    </>
  );
}

/** Rows that need the PO; a link only where the role may open the target page. */
function Todo({ todo }: { todo: AdminOverview['todo'] }) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const router = useRouter();
  const access = useAdminAccess();
  const role = access.state === 'ok' ? access.role : null;
  const rows = todoRows(todo);
  if (rows.length === 0) {
    return (
      <Text variant="subheadline" color="secondary">
        {t('overview.todoNone')}
      </Text>
    );
  }
  return (
    <GroupedList header={t('overview.todo')}>
      {rows.map((row) => {
        const allowed = canOpenPage(role, row.page);
        return (
          <ListRow
            key={row.key}
            title={t(`overview.todoItem.${row.key}`)}
            value={row.count === null ? t('page.noData') : fmt.number(row.count)}
            chevron={allowed}
            onPress={allowed ? () => router.push(row.href) : undefined}
          />
        );
      })}
    </GroupedList>
  );
}
