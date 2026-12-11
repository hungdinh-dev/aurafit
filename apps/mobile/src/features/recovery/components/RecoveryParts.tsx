/** Building blocks of the 9c recovery screens: head rows, region chips, swatch legend. */
import type { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkoutFormat } from '@/features/workout/useFormat';
import { MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { REGION_KEYS, type RecoveryRegion } from '../useRecovery';

/** One muscle head: colour dot · name + region · time left · recovery % (9c list row). */
export function HeadRow({
  head,
  title,
  subtitle,
  color,
  selected,
  onPress,
  onLongPress,
}: {
  head: workout.HeadRecovery;
  title: string;
  subtitle: string;
  color: string;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const fmt = useWorkoutFormat();
  const untrained = head.lastTrainedAt === null;
  const eta = untrained
    ? t('recovery.notTrained')
    : head.hoursUntilReady > 0
      ? t('recovery.remaining', { hours: fmt.num(Math.ceil(head.hoursUntilReady), 0) })
      : t('recovery.band.ready');
  const pct = untrained ? '–' : t('recovery.pct', { value: Math.round(head.recoveryPct) });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={`${title}, ${subtitle}: ${eta}, ${pct}`}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: selected ? colors.fill : 'transparent', opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.rowText}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="footnote" color="secondary" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text variant="subheadline" color="secondary" numberOfLines={1}>
        {eta}
      </Text>
      <Text variant="headline" style={styles.pct} align="right">
        {pct}
      </Text>
    </Pressable>
  );
}

/** 4-column region chips ("Theo vùng cơ"); the dot shows the region's most fatigued head. */
export function RegionChips({
  value,
  onChange,
  dotColor,
}: {
  value: RecoveryRegion;
  onChange: (r: RecoveryRegion) => void;
  dotColor: (r: RecoveryRegion) => string;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('recovery.byRegion')}>
      {REGION_KEYS.map((r) => {
        const on = r === value;
        return (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              haptics.selection();
              onChange(r);
            }}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: on ? colors.label : colors.surface,
                borderColor: on ? colors.label : colors.separator,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <View style={[styles.chipDot, { backgroundColor: dotColor(r) }]} />
            <Text variant="footnote" weight="600" color={on ? colors.background : colors.label} numberOfLines={1}>
              {t(`recovery.region.${r}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Centered legend with rounded-square swatches (9c). Every colour carries a text label. */
export function SwatchLegend({ items }: { items: readonly { key: string; color: string; label: string }[] }) {
  return (
    <View style={styles.legend} accessibilityRole="summary">
      {items.map((i) => (
        <View key={i.key} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: i.color }]} />
          <Text variant="caption" color="secondary">
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 58,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  pct: { minWidth: 46 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexBasis: '22%',
    flexGrow: 1,
    minHeight: MIN_TOUCH,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
});
