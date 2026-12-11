import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { ListRow, SymbolIcon, haptics, useTheme } from '@/ui';

import { supplementDateOf, useLogDose, useSupplementLogs, useSupplements } from '../tracking';
import { sfx } from '@/lib/sfx';

/** Today's supplement doses for the Today list: `null` until the user has added one. */
export function useTodaySupplements(today: string, nowMin: number) {
  const supplements = useSupplements();
  const logs = useSupplementLogs(today, today);
  const rows = supplements.data ?? [];
  const checklist = health.dayChecklist(rows, logs.data ?? [], today, supplementDateOf);
  if (rows.length === 0 || checklist.length === 0) return null;
  return { checklist, counts: health.checklistCounts(checklist), next: health.nextDue(checklist, nowMin) };
}

/**
 * "Thực phẩm chức năng 1/2 · Tiếp: Omega-3 · Sau ăn tối" with a quick tick for that next dose.
 * Not part of the daily score (an adherence list, not a habit target).
 */
export function TodaySupplementsRow({
  today,
  data,
  canWrite,
  onOpen,
}: {
  today: string;
  data: NonNullable<ReturnType<typeof useTodaySupplements>>;
  canWrite: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const logDose = useLogDose(today, today);
  const { counts, next } = data;
  const anchor = next ? t(`supp.anchor.${next.dose.anchor}`) : '';

  return (
    <ListRow
      icon="checkmark.seal.fill"
      iconColor={colors.icon.green}
      title={t('today.supplements')}
      subtitle={next ? t('today.supplementsNext', { name: next.name, anchor }) : t('today.supplementsDone')}
      value={t('today.supplementsValue', { taken: counts.taken, total: counts.total })}
      onPress={onOpen}
      trailing={
        next ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('supp.takeA11y', { name: next.name, anchor })}
            disabled={!canWrite || logDose.isPending}
            hitSlop={6}
            onPress={() => {
              haptics.success();
              sfx.play('tick');
              logDose.mutate(
                { supplementId: next.supplementId, date: today, doseKey: next.dose.key, status: 'taken' },
                { onError: () => haptics.error() },
              );
            }}
            style={({ pressed }) => [
              styles.tick,
              { backgroundColor: colors.tintSoft, opacity: !canWrite ? 0.4 : pressed ? 0.6 : 1 },
            ]}>
            <SymbolIcon name="checkmark" size={16} color="tint" weight="bold" />
          </Pressable>
        ) : undefined
      }
      chevron
    />
  );
}

const styles = StyleSheet.create({
  tick: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
});
