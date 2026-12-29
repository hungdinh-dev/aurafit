import { StyleSheet, View } from 'react-native';

import { LIVE_OPACITY } from '@/features/today/components/DeficitBars';
import { GrowIn, Skeleton, SkeletonGroup, Text, spacing, staggerDelay, useTheme } from '@/ui';

import type { BarChart } from '../chart';

/** Room above the tallest bar for its number. */
const VALUE_ROOM = 20;
/** Up to this many bars each carries its number; more would not fit a phone. */
const MAX_WITH_VALUES = 8;
const SKELETON = [0.45, 0.7, 0.55, 0.85, 0.6, 0.4, 0.75] as const;

export interface ValueBarsProps {
  chart: BarChart;
  height: number;
  color: string;
  /** Number on top of a bar. */
  format: (v: number) => string;
  /** Text at the right end of the dashed target line. */
  targetLabel?: string;
  loading: boolean;
  accessibilityLabel: string;
}

/**
 * Bars of the Tiến độ tab (boards TD2 / TD3): straight on the page, a number on each bar, the target
 * as a dashed line. An empty day keeps a short track so the week stays readable; today is faded.
 */
export function ValueBars({ chart, height, color, format, targetLabel, loading, accessibilityLabel }: ValueBarsProps) {
  const { colors } = useTheme();
  if (loading) {
    return (
      <SkeletonGroup style={{ height: height + VALUE_ROOM + 20, justifyContent: 'flex-end' }}>
        <View style={styles.plot}>
          {SKELETON.map((r, i) => (
            <View key={i} style={styles.col}>
              <Skeleton height={Math.round(r * height)} radius={6} />
            </View>
          ))}
        </View>
      </SkeletonGroup>
    );
  }
  const withValues = chart.bars.length <= MAX_WITH_VALUES;
  // Many bars: a date under every `step`-th one, using the empty room after it.
  const step = chart.bars.length > MAX_WITH_VALUES + 4 ? Math.ceil(chart.bars.length / 5) : 1;
  const barHeight = (ratio: number) => Math.max(3, Math.round(ratio * height));
  const target = chart.targetRatio === null ? null : Math.min(1, chart.targetRatio) * height;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ gap: 6 }}>
      <View style={[styles.plot, { height: height + VALUE_ROOM }]}>
        {chart.bars.map((b, i) => (
          <View key={b.key} style={styles.col}>
            <GrowIn
              delay={staggerDelay(i, 30)}
              style={{
                height: barHeight(b.ratio),
                borderRadius: withValues ? 6 : 4,
                // Over target: the `fat` data colour, ≥ 5:1 on the page in both themes.
                backgroundColor: b.ratio === 0 ? colors.fill : b.over ? colors.data.fat : color,
                opacity: b.live && b.ratio > 0 ? LIVE_OPACITY : 1,
              }}
            />
          </View>
        ))}
        {target !== null ? (
          <>
            <View style={[styles.target, { bottom: target, borderColor: colors.tertiaryLabel }]} />
            {targetLabel ? (
              <Text variant="caption" color="secondary" style={[styles.targetLabel, { bottom: target + 2, backgroundColor: colors.background }]}>
                {targetLabel}
              </Text>
            ) : null}
          </>
        ) : null}
        {/* Above the target line, on the page colour, so the line never strikes a number through. */}
        {withValues ? (
          <View style={styles.values} pointerEvents="none">
            {chart.bars.map((b) => (
              <View key={b.key} style={styles.col}>
                {b.value !== null && b.value > 0 ? (
                  <Text
                    variant="caption"
                    color="secondary"
                    align="center"
                    numberOfLines={1}
                    style={[styles.value, { marginBottom: barHeight(b.ratio) + 2, backgroundColor: colors.background }]}>
                    {format(b.value)}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.labels}>
        {chart.bars.map((b, i) =>
          i % step === 0 ? (
            <View key={b.key} style={{ flex: Math.min(step, chart.bars.length - i), minWidth: 0 }}>
              <Text variant="caption" color="secondary" align={step > 1 ? 'left' : 'center'} numberOfLines={1}>
                {b.label}
              </Text>
            </View>
          ) : null
        )}
      </View>
    </View>
  );
}

const GAP = spacing.sm;
const styles = StyleSheet.create({
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: GAP },
  values: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', gap: GAP },
  labels: { flexDirection: 'row', gap: GAP },
  col: { flex: 1, minWidth: 0, justifyContent: 'flex-end', gap: 4 },
  // Numbers may be wider than their bar ("7 giờ 15"): they use the gap on both sides.
  value: { alignSelf: 'center', marginHorizontal: -GAP / 2, fontSize: 11, fontVariant: ['tabular-nums'] },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderStyle: 'dashed' },
  targetLabel: { position: 'absolute', right: 0, paddingLeft: 4 },
});
