import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';

import { BarChart } from '@/features/progress/components/BarChart';
import { buildBars } from '@/features/progress/chart';
import {
  Button,
  GroupedList,
  ListRow,
  ProgressBar,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  Text,
  radii,
  spacing,
  useTheme,
} from '@/ui';

import { adminErrorKey } from '../api';
import { ADMIN_RANGES, type AdminRange } from '../insights';
import { canOpenPage, type AdminPage } from '../roles';
import { AccessState, AdminSection, Notice, adminContentStyle, useAdminAccess, useAdminFormat } from './common';
import { AdminFrame, useAdminWide } from './frame';
import { AdminWidePage, TableHead, WideCard, cellSize, type Column } from './wide';

/**
 * Shared pieces of the admin data pages (boards A2, A3, A7, A8, A14, A18, A19): page with its access
 * check, loading and error states, number tiles, day bars, shares and one table that becomes a list
 * on a phone.
 */

/** Is this page open to the signed-in role? Hooks take it as `enabled`. */
export function useAdminPageOpen(page: AdminPage): boolean {
  const access = useAdminAccess();
  return access.state === 'ok' && canOpenPage(access.role, page);
}

export type PageQuery = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isRefetching: boolean;
  error: unknown;
  data: unknown;
  refetch: () => unknown;
};

/**
 * Page of one RPC. `children` renders once data is there; before that a skeleton, after a failed first
 * load the reason with "Thử lại". A failed refresh keeps the old numbers and says so.
 */
export function AdminDataPage({
  page,
  group,
  title,
  query,
  updatedAt,
  controls,
  children,
}: {
  page: AdminPage;
  /** Menu group shown before the title on wide windows. */
  group: string;
  title: string;
  query: PageQuery;
  /** Server time of the numbers. */
  updatedAt?: string;
  /** Range or filters, above the content. They stay visible while loading. */
  controls?: React.ReactNode;
  children: () => React.ReactNode;
}) {
  const { t } = useTranslation(['adminStats', 'admin', 'common']);
  const fmt = useAdminFormat();
  const wide = useAdminWide();
  const access = useAdminAccess();
  if (access.state !== 'ok' || !canOpenPage(access.role, page)) {
    return (
      <AdminFrame>
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={title} />
      </AdminFrame>
    );
  }

  const refresh = () => void query.refetch();
  const failed = query.isError ? (
    <Notice
      tone="danger"
      title={t(query.data === undefined ? 'adminStats:page.loadError' : 'adminStats:page.refreshError')}
      text={t(`admin:${adminErrorKey(query.error)}`)}
    />
  ) : null;
  const body = (
    <>
      {controls}
      {failed}
      {query.data === undefined ? (
        query.isPending && !query.isError ? (
          <PageSkeleton />
        ) : (
          <Button title={t('common:actions.retry')} variant="gray" loading={query.isFetching} onPress={refresh} />
        )
      ) : (
        children()
      )}
    </>
  );
  const updated = updatedAt ? t('adminStats:page.updated', { time: fmt.dateTime(updatedAt) }) : null;

  return (
    <AdminFrame>
      {wide ? (
        <AdminWidePage
          crumb={group === title ? undefined : `${group} / ${title}`}
          title={title}
          actions={
            <>
              {updated ? (
                <Text variant="footnote" color="secondary">
                  {updated}
                </Text>
              ) : null}
              <Button
                title={t('adminStats:page.refresh')}
                variant="gray"
                size="small"
                loading={query.isRefetching}
                onPress={refresh}
              />
            </>
          }>
          {body}
        </AdminWidePage>
      ) : (
        <Screen
          title={title}
          contentStyle={adminContentStyle}
          scrollProps={{ refreshControl: <RefreshControl refreshing={query.isRefetching} onRefresh={refresh} /> }}>
          {body}
          {updated ? (
            <Text variant="footnote" color="secondary" align="center">
              {updated}
            </Text>
          ) : null}
        </Screen>
      )}
    </AdminFrame>
  );
}

function PageSkeleton() {
  return (
    <View style={styles.stack}>
      <SkeletonGroup style={styles.tiles}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.tileSlot}>
            <Skeleton height={86} radius={radii.inner} />
          </View>
        ))}
      </SkeletonGroup>
      <SkeletonRows rows={5} subtitle />
    </View>
  );
}

/** 7 / 30 / 90 days. */
export function RangeControl({ value, onChange }: { value: AdminRange; onChange: (days: AdminRange) => void }) {
  const { t } = useTranslation('adminStats');
  return (
    <SegmentedControl
      style={styles.range}
      segmentHeight={36}
      accessibilityLabel={t('page.range')}
      options={ADMIN_RANGES.map((days) => ({ value: String(days), label: t('page.days', { count: days }) }))}
      value={String(value)}
      onChange={(v) => onChange(ADMIN_RANGES.find((days) => String(days) === v) ?? 30)}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Numbers

export type Tile = { label: string; value: string; note?: string; tone?: 'normal' | 'danger'; onPress?: () => void };

/** Number tiles: two in a row on a phone; on a wide window one row of up to five, six as 3 + 3. */
export function StatTiles({ tiles }: { tiles: readonly Tile[] }) {
  const { colors } = useTheme();
  const wide = useAdminWide();
  const perRow = tiles.length === 6 ? 3 : Math.min(tiles.length, 5);
  return (
    <View style={styles.tiles}>
      {tiles.map((tile) => (
        <View key={tile.label} style={[styles.tileSlot, wide && { flexBasis: `${Math.floor(100 / perRow) - 3}%` }]}>
          <Pressable
            accessible
            accessibilityRole={tile.onPress ? 'button' : 'text'}
            accessibilityLabel={[tile.label, tile.value, tile.note].filter(Boolean).join(', ')}
            disabled={!tile.onPress}
            onPress={tile.onPress}
            style={({ pressed }) => [
              styles.tile,
              { backgroundColor: pressed ? colors.fill : colors.surface, borderColor: colors.separator },
            ]}>
            <Text variant="footnote" color="secondary">
              {tile.label}
            </Text>
            <Text variant="title" weight="700" color={tile.tone === 'danger' ? 'destructive' : 'label'}>
              {tile.value}
            </Text>
            {tile.note ? (
              <Text variant="caption" color="secondary">
                {tile.note}
              </Text>
            ) : null}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Card on wide windows, captioned section on a phone. */
export function DataSection({
  title,
  detail,
  note,
  children,
}: {
  title: string;
  /** Muted text beside the title. */
  detail?: string;
  /** Explanation under the content. */
  note?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const wide = useAdminWide();
  if (wide) {
    return (
      <WideCard title={title} detail={detail} footer={note}>
        <View style={styles.cardBody}>{children}</View>
      </WideCard>
    );
  }
  return (
    <AdminSection title={detail ? `${title} · ${detail}` : title} note={note}>
      <View style={[styles.phoneCard, { backgroundColor: colors.surface }]}>{children}</View>
    </AdminSection>
  );
}

/** One bar per day under its highest value. The caller says in words what the picture shows. */
export function DayBars({
  days,
  accessibilityLabel,
  empty,
  format,
}: {
  days: readonly { date: string; value: number }[];
  accessibilityLabel: string;
  /** Text of the highest value (default: a plain number). */
  format?: (value: number) => string;
  /** Shown instead of the chart when every day is 0. */
  empty: string;
}) {
  const { t } = useTranslation('adminStats');
  const fmt = useAdminFormat();
  const max = Math.max(0, ...days.map((d) => d.value));
  if (max === 0) {
    return (
      <Text variant="subheadline" color="secondary">
        {empty}
      </Text>
    );
  }
  const chart = buildBars(
    days.map((d) => ({ key: d.date, label: `${Number(d.date.slice(8, 10))}/${Number(d.date.slice(5, 7))}`, value: d.value / max })),
  );
  return (
    <View style={styles.chart}>
      <Text variant="footnote" color="secondary">
        {t('page.highest', { value: format ? format(max) : fmt.number(max) })}
      </Text>
      <BarChart chart={chart} accessibilityLabel={accessibilityLabel} />
    </View>
  );
}

/** Named shares of a total, longest first as given: label, count, percent and a bar. */
export function ShareList({ items }: { items: readonly { label: string; value: number }[] }) {
  const fmt = useAdminFormat();
  const total = items.reduce((sum, i) => sum + i.value, 0);
  return (
    <View style={styles.shares}>
      {items.map((i) => {
        const ratio = total > 0 ? i.value / total : 0;
        const percent = `${Math.round(ratio * 100)}%`;
        return (
          <View key={i.label} style={styles.share}>
            <View style={styles.shareRow}>
              <Text variant="subheadline" style={styles.flex}>
                {i.label}
              </Text>
              <Text variant="subheadline" weight="600">
                {fmt.number(i.value)}
              </Text>
              <Text variant="footnote" color="secondary" align="right" style={styles.percent}>
                {percent}
              </Text>
            </View>
            <ProgressBar progress={ratio} />
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Table

/** Below this window width a table has no room for every column (tablet, small laptop window). */
const TABLE_ROOMY_MIN = 1200;

export type DataColumn<Row> = Column & {
  key: string;
  render: (row: Row) => React.ReactNode;
  /** Key of the column whose cell takes this value as a second line while the window is not roomy. */
  under?: string;
};

/** Table on a wide window, list on a phone (`phone` says what a row looks like there). */
export function DataTable<Row>({
  title,
  detail,
  note,
  right,
  rows,
  rowKey,
  columns,
  phone,
  empty,
  onPressRow,
  selectedKey,
  more,
}: {
  title: string;
  detail?: string;
  note?: string;
  right?: React.ReactNode;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: readonly DataColumn<Row>[];
  phone: (row: Row) => { title: string; subtitle?: string; value?: string; trailing?: React.ReactNode };
  empty: string;
  onPressRow?: (row: Row) => void;
  selectedKey?: string | null;
  /** "Tải thêm" under the last row. */
  more?: { hasMore: boolean; loading: boolean; onPress: () => void };
}) {
  const { t } = useTranslation('adminStats');
  const { colors } = useTheme();
  const wide = useAdminWide();
  const { width } = useWindowDimensions();
  const folds = width < TABLE_ROOMY_MIN;
  const shown = folds ? columns.filter((c) => !c.under) : columns;
  const moreButton = more?.hasMore ? (
    <Button title={t('page.more')} variant="gray" size={wide ? 'small' : undefined} loading={more.loading} onPress={more.onPress} />
  ) : null;

  if (!wide) {
    return (
      <View style={styles.phoneTable}>
        {right}
        <GroupedList header={detail ? `${title} · ${detail}` : title} footer={note}>
          {rows.length === 0 ? (
            <ListRow title={empty} />
          ) : (
            rows.map((row) => {
              const p = phone(row);
              return (
                <ListRow
                  key={rowKey(row)}
                  title={p.title}
                  subtitle={p.subtitle}
                  subtitleLines={3}
                  value={p.value}
                  trailing={p.trailing}
                  accessibilityLabel={[p.title, p.subtitle, p.value].filter(Boolean).join(', ')}
                  chevron={!!onPressRow}
                  onPress={onPressRow ? () => onPressRow(row) : undefined}
                />
              );
            })
          )}
        </GroupedList>
        {moreButton}
      </View>
    );
  }

  return (
    <WideCard title={title} detail={detail} right={right} footer={note}>
      {rows.length === 0 ? (
        <Text variant="subheadline" color="secondary" style={styles.cardBody}>
          {empty}
        </Text>
      ) : (
        <View role="table">
          <TableHead columns={[...shown]} />
          {rows.map((row) => {
            const id = rowKey(row);
            const cells = (
              <Fragment>
                {shown.map((c) => {
                  const cell = c.render(row);
                  const below = folds ? columns.filter((other) => other.under === c.key) : [];
                  return (
                    <View key={c.key} style={[styles.td, cellSize(c), c.align === 'right' && styles.end]}>
                      {typeof cell === 'string' ? (
                        <Text variant="footnote" align={c.align === 'right' ? 'right' : undefined}>
                          {cell}
                        </Text>
                      ) : (
                        cell
                      )}
                      {below.map((other) => (
                        <Text key={other.key} variant="caption" color="secondary">
                          {other.render(row)}
                        </Text>
                      ))}
                    </View>
                  );
                })}
              </Fragment>
            );
            const rowStyle = [styles.tr, { borderTopColor: colors.separator }];
            return onPressRow ? (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedKey === id }}
                onPress={() => onPressRow(row)}
                style={({ pressed }) => [
                  ...rowStyle,
                  (pressed || selectedKey === id) && { backgroundColor: selectedKey === id ? colors.tintSoft : colors.fill },
                ]}>
                {cells}
              </Pressable>
            ) : (
              <View key={id} role="row" style={rowStyle}>
                {cells}
              </View>
            );
          })}
        </View>
      )}
      {moreButton ? <View style={styles.more}>{moreButton}</View> : null}
    </WideCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: 20 },
  range: { width: '100%', maxWidth: 420 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tileSlot: { flexGrow: 1, flexBasis: '45%', minWidth: 140 },
  tile: {
    flexGrow: 1,
    gap: 2,
    padding: spacing.lg,
    borderRadius: radii.inner,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chart: { gap: spacing.sm },
  cardBody: { padding: spacing.lg },
  phoneCard: { padding: spacing.lg, borderRadius: radii.inner },
  shares: { gap: spacing.md },
  share: { gap: 6 },
  shareRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  percent: { width: 44 },
  phoneTable: { gap: spacing.md },
  tr: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  td: { paddingHorizontal: spacing.md, paddingVertical: 10 },
  end: { alignItems: 'flex-end' },
  more: { padding: spacing.md, alignItems: 'flex-start' },
});
