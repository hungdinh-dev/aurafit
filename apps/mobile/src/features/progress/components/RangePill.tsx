import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { PressScale, SymbolIcon, Text, dialog, haptics, radii, spacing, useTheme } from '@/ui';

import { TAB_RANGES, type TabRange } from '../chart';

/** "Tuần này ⌄": the time range of the chart below, picked from a short list (board TD2 / TD3). */
export function RangePill({ value, onChange }: { value: TabRange; onChange: (r: TabRange) => void }) {
  const { t } = useTranslation(['progress', 'common']);
  const { colors } = useTheme();
  const pick = async () => {
    haptics.selection();
    const next = await dialog.choose<TabRange>({
      title: t('rangeA11y'),
      options: TAB_RANGES.map((r) => ({ label: t(`tab.range.${r}`), value: r })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (next) onChange(next);
  };
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={t('tab.rangePill', { range: t(`tab.range.${value}`) })}
      hitSlop={6}
      onPress={() => void pick()}
      style={[styles.pill, { backgroundColor: colors.fill }]}>
      <Text variant="subheadline" weight="600" numberOfLines={1}>
        {t(`tab.range.${value}`)}
      </Text>
      <SymbolIcon name="chevron.down" size={12} color="label" weight="semibold" />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: 34, borderRadius: radii.pill, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
