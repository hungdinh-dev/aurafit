import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';

import { Button, Text, radii, spacing, useTheme } from '@/ui';

import type { ConfigHistoryEntry } from '../api';
import { Pill, useAdminFormat } from './common';

/**
 * Pieces of the wide admin layout (web admin boards A23 / A24): page with breadcrumb + title +
 * actions, two columns, bordered cards and table rows.
 */

/** Page of the wide layout: "Nội dung / Khảo sát vào app", title, actions on the right. */
export function AdminWidePage({
  crumb,
  title,
  actions,
  children,
  scrollProps,
}: {
  crumb?: string;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  scrollProps?: Omit<ScrollViewProps, 'children' | 'contentContainerStyle'>;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      {...scrollProps}
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <View style={styles.headerText}>
          {crumb ? (
            <Text variant="footnote" color="secondary">
              {crumb}
            </Text>
          ) : null}
          <Text variant="title" accessibilityRole="header" style={styles.h1}>
            {title}
          </Text>
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {children}
    </ScrollView>
  );
}

/** Two columns, the first a bit wider (A23 / A24 `grid2`). */
export function WideColumns({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return (
    <View style={styles.columns}>
      <View style={[styles.column, styles.leftColumn]}>{left}</View>
      <View style={[styles.column, styles.rightColumn]}>{right}</View>
    </View>
  );
}

/** Bordered card with an optional header row (title, muted text, controls on the right). */
export function WideCard({
  title,
  detail,
  right,
  children,
  footer,
  style,
}: {
  title?: string;
  detail?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }, style]}>
      {title || right ? (
        <View style={[styles.cardHeader, { borderBottomColor: colors.separator }]}>
          {title ? (
            <Text variant="headline" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {detail ? (
            <Text variant="footnote" color="secondary" style={styles.flex} numberOfLines={1}>
              {detail}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          {right}
        </View>
      ) : null}
      {children}
      {footer ? (
        <Text variant="caption" color="secondary" style={[styles.cardFooter, { borderTopColor: colors.separator }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export type Column = { label: string; width?: number; flex?: number; align?: 'left' | 'right' };

/** Header row of a table: grey band, small semibold labels. */
export function TableHead({ columns }: { columns: Column[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tr, { backgroundColor: colors.background }]}>
      {columns.map((c, i) => (
        <View key={`${c.label}-${i}`} style={[styles.td, cellSize(c)]}>
          <Text variant="caption" color="secondary" weight="600" align={c.align === 'right' ? 'right' : undefined}>
            {c.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function cellSize(c: Pick<Column, 'width' | 'flex'>): ViewStyle {
  return c.width != null ? { width: c.width } : { flex: c.flex ?? 1, minWidth: 0 };
}

/** Published versions as a table (A23 / A24 "Lịch sử xuất bản"), newest first. */
export function HistoryTable({
  history,
  canRollback,
  busyVersion,
  onRollback,
}: {
  history: ConfigHistoryEntry[];
  canRollback: boolean;
  busyVersion: number | null;
  onRollback: (entry: ConfigHistoryEntry) => void;
}) {
  const { t } = useTranslation('admin');
  const fmt = useAdminFormat();
  const { colors } = useTheme();
  const columns: Column[] = [
    { label: t('wide.version'), width: 72 },
    { label: t('wide.date'), width: 150 },
    { label: t('wide.by'), width: 160 },
    { label: t('wide.change'), flex: 1 },
    { label: '', width: 170, align: 'right' },
  ];
  const liveVersion = history[0]?.version;
  return (
    <WideCard title={t('history.title')} footer={canRollback && history.length > 1 ? t('history.footer') : undefined}>
      {history.length === 0 ? (
        <Text variant="subheadline" color="secondary" style={styles.empty}>
          {t('history.empty')}
        </Text>
      ) : (
        <View role="table">
          <TableHead columns={columns} />
          {history.map((h) => {
            const what = h.rolledBackFrom != null ? t('history.rolledBack', { version: h.rolledBackFrom }) : h.note;
            return (
              <View key={h.version} role="row" style={[styles.tr, styles.rowBorder, { borderTopColor: colors.separator }]}>
                <View style={[styles.td, cellSize(columns[0]!)]}>
                  <Text variant="subheadline" weight="600">
                    {t('hub.version', { version: h.version })}
                  </Text>
                </View>
                <View style={[styles.td, cellSize(columns[1]!)]}>
                  <Text variant="footnote" color="secondary">
                    {fmt.dateTime(h.publishedAt)}
                  </Text>
                </View>
                <View style={[styles.td, cellSize(columns[2]!)]}>
                  <Text variant="footnote" numberOfLines={1}>
                    {h.by || '—'}
                  </Text>
                </View>
                <View style={[styles.td, cellSize(columns[3]!)]}>
                  <Text variant="footnote" color={what ? 'label' : 'secondary'}>
                    {what || '—'}
                  </Text>
                </View>
                <View style={[styles.td, styles.end, cellSize(columns[4]!)]}>
                  {h.version === liveVersion ? (
                    <Pill tone="accent" label={t('history.live')} />
                  ) : busyVersion === h.version ? (
                    <ActivityIndicator color={colors.secondaryLabel} />
                  ) : canRollback ? (
                    <Button
                      title={t('history.rollback')}
                      variant="gray"
                      size="small"
                      disabled={busyVersion !== null}
                      accessibilityLabel={t('history.rollbackA11y', { version: h.version })}
                      onPress={() => onRollback(h)}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </WideCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  page: { paddingHorizontal: spacing.xxl, paddingTop: spacing.xl, paddingBottom: spacing.xxxl, gap: 20 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  headerText: { flexShrink: 1, gap: 4, minWidth: 0 },
  h1: { fontSize: 26, lineHeight: 32 },
  actions: { marginLeft: 'auto', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  column: { minWidth: 0, gap: spacing.lg },
  leftColumn: { flex: 1.25 },
  rightColumn: { flex: 1 },
  card: { borderRadius: radii.inner, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cardFooter: { paddingHorizontal: spacing.lg, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  tr: { flexDirection: 'row', alignItems: 'center' },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth },
  td: { paddingHorizontal: spacing.md, paddingVertical: 10 },
  end: { alignItems: 'flex-end' },
  empty: { padding: spacing.lg },
});
