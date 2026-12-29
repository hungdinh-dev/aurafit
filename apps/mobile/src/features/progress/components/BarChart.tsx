import { StyleSheet, View } from 'react-native';

import { Text, spacing, useTheme } from '@/ui';

import type { BarChart as Chart } from '../chart';

const HEIGHT = 120;

/** Simple vertical bar chart drawn with Views (no chart library). */
export function BarChart({ chart, accessibilityLabel }: { chart: Chart; accessibilityLabel: string }) {
  const { colors } = useTheme();
  const narrow = chart.bars.length > 10;
  // A quarter of a year of days on a phone leaves about 3 pt per bar.
  const gap = chart.bars.length > 60 ? 0.5 : narrow ? 1.5 : 4;
  // Many bars: label every `step`-th bar and let its label use the empty cells after it (left
  // aligned), so dates like "28/9" fit instead of being cut to "2…" inside one thin column.
  const step = narrow ? Math.ceil(chart.bars.length / 5) : 1;
  const labelGroups = chart.bars
    .map((b, i) => ({ bar: b, span: Math.min(step, chart.bars.length - i) }))
    .filter((_, i) => i % step === 0);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ gap: spacing.xs }}>
      <View style={[styles.plot, { height: HEIGHT }]}>
        {chart.targetRatio !== null ? (
          <View
            style={[
              styles.target,
              { bottom: Math.min(1, chart.targetRatio) * HEIGHT, borderColor: colors.secondaryLabel },
            ]}
          />
        ) : null}
        {chart.bars.map((b) => (
          <View key={b.key} style={[styles.col, { marginHorizontal: gap }]}>
            <View
              style={{
                height: Math.max(3, b.ratio * HEIGHT),
                borderRadius: 4,
                // Over target: the `fat` data colour (Progress mockup) – ≥ 5:1 on the card in both themes.
                backgroundColor: b.ratio === 0 ? colors.fill : b.over ? colors.data.fat : colors.tint,
              }}
            />
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {labelGroups.map(({ bar, span }) => (
          <View key={bar.key} style={{ flex: span, marginHorizontal: gap }}>
            <Text variant="caption" color="secondary" align={step > 1 ? 'left' : 'center'} numberOfLines={1}>
              {bar.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { flexDirection: 'row', alignItems: 'flex-end' },
  col: { flex: 1, justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
});
