import { StyleSheet, View } from 'react-native';

import { LIVE_OPACITY } from '@/features/today/components/DeficitBars';
import { GrowIn, Text, staggerDelay, useTheme } from '@/ui';

export interface IntakeBar {
  key: string;
  /** Axis label ('' to leave it out on long ranges). */
  label: string;
  /** kcal eaten (a month's mean in Year mode); `null` = unlogged / no data. */
  value: number | null;
  /** That day's target (plan + bonus); over it the bar turns orange. */
  target: number | null;
  /** Today / the current month: faded, provisional (BR-4). */
  live?: boolean;
  future?: boolean;
  /** Short text above an empty bar ("chưa ghi" / "chưa có dữ liệu"), short ranges only. */
  note?: string;
}

const LABEL_ROW = 18;
const STUB = 4;
const MIN_BAR = 3;

/**
 * Intake vs target columns (Thống kê, PRG-05 FR-12): one bar per day (per month in Year mode), the
 * dashed line at the mean target, over-target bars in orange, unlogged days as grey stubs. Bars
 * grow from the baseline (`GrowIn`).
 */
export function IntakeBars({
  bars,
  targetKcal,
  targetLabel,
  height,
  barWidth = 22,
}: {
  bars: readonly IntakeBar[];
  /** The dashed target line; `null` hides it. */
  targetKcal: number | null;
  targetLabel: string | null;
  /** Plot height without the label row. */
  height: number;
  barWidth?: number;
}) {
  const { colors } = useTheme();
  const top = Math.max(1, targetKcal ?? 0, ...bars.map((b) => b.value ?? 0)) * 1.12;
  const y = (kcal: number) => height - (kcal / top) * height;
  const hasLabels = bars.some((b) => b.label !== '');
  const center = { left: '50%' as const, marginLeft: -barWidth / 2, width: barWidth };

  return (
    <View style={{ height: height + (hasLabels ? LABEL_ROW : 0) }}>
      <View style={[styles.base, { top: height, backgroundColor: colors.tertiaryLabel }]} />
      {targetKcal !== null ? (
        <>
          <View style={[styles.target, { top: y(targetKcal), borderColor: colors.secondaryLabel }]} />
          {targetLabel ? (
            <Text variant="caption" color="tertiary" style={[styles.targetLabel, { top: Math.max(0, y(targetKcal) - 18) }]}>
              {targetLabel}
            </Text>
          ) : null}
        </>
      ) : null}
      <View style={[styles.plot, { height }]}>
        {bars.map((b, i) => (
          <View key={b.key} style={styles.col}>
            {b.future ? null : b.value === null ? (
              <>
                <View style={[styles.abs, center, styles.stub, { top: height - STUB, backgroundColor: colors.separatorStrong }]} />
                {b.note ? (
                  <Text variant="caption" color="tertiary" align="center" numberOfLines={1} style={[styles.abs, styles.note, { top: height - 22 }]}>
                    {b.note}
                  </Text>
                ) : null}
              </>
            ) : (
              <GrowIn
                delay={staggerDelay(i)}
                style={[
                  styles.abs,
                  center,
                  styles.bar,
                  {
                    top: Math.min(y(b.value), height - MIN_BAR),
                    height: Math.max(MIN_BAR, height - y(b.value)),
                    backgroundColor: b.target !== null && b.value > b.target ? colors.data.fat : colors.tint,
                    opacity: b.live ? LIVE_OPACITY : 1,
                  },
                ]}
              />
            )}
          </View>
        ))}
      </View>
      {hasLabels ? (
        <View style={styles.labels}>
          {bars.map((b) => (
            <View key={b.key} style={styles.labelSlot}>
              {b.label !== '' ? (
                <Text
                  variant="caption"
                  align="center"
                  numberOfLines={1}
                  color={b.future ? 'tertiary' : 'secondary'}
                  style={styles.labelText}>
                  {b.label}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth * 2 },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  targetLabel: { position: 'absolute', right: 0 },
  plot: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row' },
  col: { flex: 1 },
  abs: { position: 'absolute' },
  bar: { borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  stub: { height: STUB, borderRadius: 2 },
  note: { left: -6, right: -6 },
  labels: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  labelSlot: { flex: 1, height: LABEL_ROW },
  // maxWidth: react-native-web caps a one-line Text at 100 % of its slot (10 px in a month): "1.."
  labelText: { position: 'absolute', width: 48, maxWidth: 48, left: '50%', marginLeft: -24 },
});
