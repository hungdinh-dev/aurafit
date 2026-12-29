import { Pressable, StyleSheet, View } from 'react-native';

import { radii, useTheme } from '@/ui';

import type { CalendarLabels } from '../useCalendarLabels';

/**
 * Every free hour is a button behind the blocks: a tap starts a note there (NOT-03). Out of the Tab order,
 * because "+" does the same without passing a hundred hours.
 */
export function FreeHours({
  dates,
  from,
  to,
  hourPx,
  labels,
  onAdd,
}: {
  dates: readonly string[];
  /** First and last hour of the grid. */
  from: number;
  to: number;
  hourPx: number;
  labels: CalendarLabels;
  onAdd: (date: string, hour: number) => void;
}) {
  const { colors } = useTheme();
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  return dates.map((date) => (
    <View key={date} style={styles.column}>
      {hours.map((hour) => (
        <Pressable
          key={hour}
          accessibilityRole="button"
          accessibilityLabel={labels.t('addAt', { day: labels.dayLabel(date), hour })}
          focusable={false}
          tabIndex={-1}
          onPress={() => onAdd(date, hour)}
          style={({ pressed }) => [styles.hour, styles.noRing, { height: hourPx }, pressed ? { backgroundColor: colors.fill } : null]}
        />
      ))}
    </View>
  ));
}

const styles = StyleSheet.create({
  column: { flex: 1, minWidth: 0 },
  hour: { width: '100%', borderRadius: radii.tile },
  // Only the closing note sheet puts the focus here: no box around an empty hour.
  noRing: { outlineStyle: 'none' } as object,
});
