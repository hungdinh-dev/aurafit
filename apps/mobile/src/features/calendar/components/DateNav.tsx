import { StyleSheet, View } from 'react-native';

import { MIN_TOUCH, PressScale, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import type { CalendarLabels } from '../useCalendarLabels';

/** Back, today and on (board LC1). */
export function DateNav({
  today,
  labels,
  onMove,
  onToday,
}: {
  today: string;
  labels: CalendarLabels;
  onMove: (direction: -1 | 1) => void;
  onToday: () => void;
}) {
  const { t, dayMonth } = labels;
  const { colors } = useTheme();
  const arrow = (direction: -1 | 1) => (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={t(direction === -1 ? 'prev' : 'next')}
      onPress={() => {
        haptics.selection();
        onMove(direction);
      }}
      style={[styles.button, { backgroundColor: colors.fill }]}>
      <SymbolIcon name={direction === -1 ? 'chevron.left' : 'chevron.right'} size={17} color="label" weight="semibold" />
    </PressScale>
  );
  return (
    <View style={styles.row}>
      {arrow(-1)}
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={t('today', { date: dayMonth(today) })}
        onPress={() => {
          haptics.selection();
          onToday();
        }}
        style={[styles.button, { backgroundColor: colors.tintSoft }]}>
        <Text variant="headline" weight="700" color="tint" maxFontSizeMultiplier={1.3} style={styles.digits}>
          {String(Number(today.slice(8)))}
        </Text>
      </PressScale>
      {arrow(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  button: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  digits: { fontVariant: ['tabular-nums'] },
});
