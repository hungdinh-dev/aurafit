import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, spacing, useTheme } from '@/ui';

/** Train tab, under the recovery line: readiness is not known yet (WRK-06); opens what it needs. */
export function ReadinessUnknownLine() {
  const { t } = useTranslation('coach');
  const { colors } = useTheme();
  const text = t('readinessInfo.unknown');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint={t('readinessInfo.hint')}
      onPress={() => router.push('/coach/readiness')}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.dot, { backgroundColor: colors.tertiaryLabel }]} />
      <Text variant="subheadline" color="secondary" numberOfLines={1} style={styles.text}>
        {text}
      </Text>
      <SymbolIcon name="chevron.right" size={12} color="tertiary" weight="semibold" />
    </Pressable>
  );
}

/** Same row as `RecoveryLine`, which it sits under. */
const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flexShrink: 1 },
});
