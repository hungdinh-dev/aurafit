/** Sets per week of a muscle with the 10–20 band behind the bars (WRK-45, board BT2). */
import { workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Text, useTheme } from '@/ui';

const HEIGHT = 110;
/** Weeks drawn at most, so each bar keeps a value above it. */
export const MAX_WEEKS = 8;

export function WeekBars({
  weeks,
  label,
  value,
  accessibilityLabel,
}: {
  weeks: readonly workout.MuscleWeek[];
  label: (week: string) => string;
  value: (sets: number) => string;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const { setsMin, setsMax } = workout.defaultVolumeTarget('chest');
  const max = Math.max(setsMax * 1.2, ...weeks.map((w) => w.sets));
  const y = (v: number) => (v / max) * HEIGHT;
  // Every label would touch the next one from six bars on.
  const every = weeks.length > 5 ? 2 : 1;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={styles.root}>
      <View style={[styles.plot, { height: HEIGHT + 22 }]}>
        <View style={[styles.band, { bottom: y(setsMin), height: y(setsMax - setsMin), backgroundColor: colors.fill }]} />
        {[setsMin, setsMax].map((v) => (
          <Text key={v} variant="caption" color="secondary" style={[styles.scale, { bottom: v === setsMin ? y(v) : y(v) - 16 }]}>
            {value(v)}
          </Text>
        ))}
        <View style={styles.bars}>
          {weeks.map((w, i) => (
            <View key={w.week} style={styles.col}>
              <Text variant="caption" weight="600" numberOfLines={1}>
                {value(w.sets)}
              </Text>
              <View
                style={[styles.bar, { height: Math.max(3, y(w.sets)), backgroundColor: colors.tint, opacity: i === weeks.length - 1 ? 1 : 0.5 }]}
              />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.labels}>
        {weeks.map((w, i) => (
          <View key={w.week} style={styles.col}>
            {(weeks.length - 1 - i) % every === 0 ? (
              <Text variant="caption" color="secondary" numberOfLines={1} style={styles.label}>
                {label(w.week)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4 },
  plot: { justifyContent: 'flex-end' },
  band: { position: 'absolute', left: 0, right: 0, borderRadius: 6 },
  scale: { position: 'absolute', right: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', marginRight: 30 },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { width: '62%', maxWidth: 44, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  labels: { flexDirection: 'row', marginRight: 30 },
  label: { minWidth: 44, textAlign: 'center' },
});
