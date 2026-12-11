import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { RowActionButton } from '@/features/nutrition/components/RowActionButton';
import { GroupedList, SkeletonRows, SymbolIcon, Text, dialog, spacing } from '@/ui';

export type Tone = 'good' | 'warn' | 'bad';

/** A status line with an icon (never color alone): good = check, warn / bad = warning sign. */
export function ToneLine({ tone, text }: { tone: Tone; text: string }) {
  const color = tone === 'good' ? 'success' : tone === 'warn' ? 'warning' : 'destructive';
  return (
    <View style={styles.tone}>
      <SymbolIcon name={tone === 'good' ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} size={15} color={color} />
      <Text variant="subheadline" color={color} style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

export type HistoryItem = { id: string; date: string; title: string; subtitle?: string; value: string };

/** Past readings, newest first, each deletable after a confirmation. */
export function MeasureHistory({
  items,
  onDelete,
  loading,
  limit = 30,
}: {
  items: readonly HistoryItem[];
  onDelete: (id: string) => void;
  loading?: boolean;
  limit?: number;
}) {
  const { t } = useTranslation(['health', 'common']);
  const f = useFormat();
  if (loading) return <SkeletonRows rows={3} subtitle />;
  const confirm = async (item: HistoryItem) => {
    const ok = await dialog.confirm({
      title: t('health:measures.deleteTitle'),
      message: `${f.dayMonth(item.date)} · ${item.value}`,
      confirmLabel: t('common:actions.delete'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (ok) onDelete(item.id);
  };
  return (
    <GroupedList header={t('health:measures.history')} footer={items.length === 0 ? t('health:measures.empty') : undefined}>
      {items.slice(0, limit).map((item) => (
        <View key={item.id} style={styles.row}>
          <View style={styles.texts}>
            <Text variant="body" numberOfLines={1}>
              {item.title}
            </Text>
            <Text variant="footnote" color="secondary" numberOfLines={2}>
              {[f.dayMonth(item.date), item.subtitle].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <RowActionButton
            symbol="trash"
            destructive
            accessibilityLabel={t('health:measures.deleteA11y', { value: item.value, date: f.dayMonth(item.date) })}
            onPress={() => void confirm(item)}
          />
        </View>
      ))}
    </GroupedList>
  );
}

const styles = StyleSheet.create({
  tone: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: 56,
  },
  texts: { flex: 1, gap: 2 },
});
