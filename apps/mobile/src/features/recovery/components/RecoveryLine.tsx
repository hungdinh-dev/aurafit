/**
 * One line of muscle recovery on the Train tab (WRK-42, board T1h): the most tired muscle and whether
 * anything else is still recovering. Opens the full picture in Tiến độ › Tập.
 */
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalogNames } from '@/features/workout/catalog';
import { MIN_TOUCH, SkeletonText, SymbolIcon, Text, spacing } from '@/ui';

import { useRecovery, useRecoveryColors } from '../useRecovery';

export function RecoveryLine() {
  const { t } = useTranslation('workout');
  const rc = useRecoveryColors();
  const names = useCatalogNames();
  const recovery = useRecovery();
  // The error state shows in the Tiến độ tab; here the line just stays out of the way.
  if (recovery.isError) return null;
  if (recovery.isLoading) {
    return (
      <View style={styles.row}>
        <SkeletonText variant="subheadline" width="70%" />
      </View>
    );
  }
  const tired = recovery.mostFatigued.filter((m) => m.band !== 'ready');
  const worst = tired[0];
  const text = worst
    ? t(tired.length === 1 ? 'train.recoveryLine.one' : 'train.recoveryLine.many', {
        name: names.muscle(worst.muscle),
        pct: Math.round(worst.recoveryPct),
        count: tired.length - 1,
      })
    : t('train.recoveryLine.ready');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint={t('train.recoveryLine.a11yHint')}
      onPress={() => router.navigate({ pathname: '/progress', params: { seg: 'train' } } as Href)}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.dot, { backgroundColor: rc[worst?.band ?? 'ready'] }]} />
      <Text variant="subheadline" color="secondary" numberOfLines={1} style={styles.text}>
        {text}
      </Text>
      <SymbolIcon name="chevron.right" size={12} color="tertiary" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flexShrink: 1 },
});
