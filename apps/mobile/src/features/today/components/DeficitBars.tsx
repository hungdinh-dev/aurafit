import { Pressable, StyleSheet, View } from 'react-native';

import { GrowIn, Text, staggerDelay, useTheme } from '@/ui';

import { barBox, deficitScale, planLineY } from '../summary';

export type DeficitBarState = 'future' | 'unlogged' | 'live' | 'closed';

export interface DeficitBar {
  key: string;
  /** Axis label under the bar ('' to leave it out on long ranges). */
  label: string;
  /** intake − expenditure; `null` for unlogged / future bars. */
  value: number | null;
  state: DeficitBarState;
  selected?: boolean;
  /** Short text above an empty bar, e.g. "chưa ghi" (short ranges only). */
  note?: string;
  /** Spoken label of the bar (pressable bars only). */
  a11y?: string;
  onPress?: () => void;
}

const LABEL_ROW = 18;
const STUB = 4;
const OUTLINE = 2;
/** Today (BR-4) is drawn at this opacity: "đang diễn ra / tạm tính". */
export const LIVE_OPACITY = 0.45;

/**
 * Deficit bars around a zero axis (PRG-05 FR-8, BR-3 → BR-5): deficits (mint) hang below the axis,
 * surpluses (orange) stand on it, today is faded, an unlogged day is a short grey stub (optionally
 * labelled "chưa ghi"), the selected day is outlined, the dashed line is the plan deficit. Bars grow
 * from the axis on mount (`GrowIn`; a deficit bar is flipped so it grows downwards).
 */
export function DeficitBars({
  bars,
  planKcal,
  planLabel,
  height,
  barWidth = 22,
}: {
  bars: readonly DeficitBar[];
  planKcal: number | null;
  planLabel: string | null;
  /** Plot height without the label row. */
  height: number;
  barWidth?: number;
}) {
  const { colors } = useTheme();
  const scale = deficitScale(
    bars.map((b) => b.value),
    planKcal,
    height,
  );
  const planY = planLineY(planKcal, scale);
  const hasLabels = bars.some((b) => b.label !== '');

  return (
    <View style={{ height: height + (hasLabels ? LABEL_ROW : 0) }}>
      <View style={[styles.axis, { top: scale.axisY, backgroundColor: colors.tertiaryLabel }]} />
      {planKcal !== null ? (
        <>
          <View style={[styles.plan, { top: planY, borderColor: colors.secondaryLabel }]} />
          {planLabel ? (
            <Text
              variant="caption"
              color="tertiary"
              style={[styles.planLabel, planY + 18 > height ? { top: planY - 18 } : { top: planY + 2 }]}>
              {planLabel}
            </Text>
          ) : null}
        </>
      ) : null}
      <View style={[styles.plot, { height }]}>
        {bars.map((b, i) => {
          const body = <BarBody bar={b} index={i} scale={scale} width={barWidth} />;
          return b.onPress ? (
            <Pressable
              key={b.key}
              accessibilityRole="button"
              accessibilityLabel={b.a11y}
              accessibilityState={{ selected: !!b.selected, disabled: b.state === 'future' }}
              disabled={b.state === 'future'}
              onPress={b.onPress}
              style={styles.col}>
              {body}
            </Pressable>
          ) : (
            <View key={b.key} style={styles.col}>
              {body}
            </View>
          );
        })}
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
                  weight={b.selected ? '700' : '500'}
                  color={b.selected ? 'label' : b.state === 'future' ? 'tertiary' : 'secondary'}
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

function BarBody({
  bar,
  index,
  scale,
  width,
}: {
  bar: DeficitBar;
  index: number;
  scale: ReturnType<typeof deficitScale>;
  width: number;
}) {
  const { colors } = useTheme();
  const center = { left: '50%' as const, marginLeft: -width / 2, width };
  const outline = bar.selected ? { borderColor: colors.label } : null;

  if (bar.state === 'future') return null;
  if (bar.value === null) {
    return (
      <>
        <View
          style={[styles.abs, center, styles.stub, { top: scale.axisY - STUB / 2, backgroundColor: colors.separatorStrong }]}
        />
        {bar.selected ? <View style={[styles.abs, styles.outline, outlineBox(scale.axisY - STUB / 2, STUB, width), outline]} /> : null}
        {bar.note ? (
          <Text variant="caption" color="tertiary" align="center" numberOfLines={1} style={[styles.abs, styles.stubText, { top: scale.axisY - 22 }]}>
            {bar.note}
          </Text>
        ) : null}
      </>
    );
  }
  const box = barBox(bar.value, scale);
  const fill = { backgroundColor: box.up ? colors.data.fat : colors.tint, opacity: bar.state === 'live' ? LIVE_OPACITY : 1 };
  return (
    <>
      {box.up ? (
        <GrowIn delay={staggerDelay(index)} style={[styles.abs, center, styles.bar, { top: box.top, height: box.height }, fill]} />
      ) : (
        // Flipped so "from bottom" grows down from the axis.
        <View style={[styles.abs, center, styles.flip, { top: box.top, height: box.height }]}>
          <GrowIn delay={staggerDelay(index)} style={[styles.fillAll, styles.bar, fill]} />
        </View>
      )}
      {bar.selected ? <View style={[styles.abs, styles.outline, outlineBox(box.top, box.height, width), outline]} /> : null}
    </>
  );
}

const outlineBox = (top: number, height: number, width: number) => ({
  top: top - OUTLINE * 2,
  height: height + OUTLINE * 4,
  left: '50%' as const,
  marginLeft: -width / 2 - OUTLINE * 2,
  width: width + OUTLINE * 4,
});

const styles = StyleSheet.create({
  axis: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth * 2 },
  plan: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  planLabel: { position: 'absolute', right: 0 },
  plot: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row' },
  col: { flex: 1 },
  abs: { position: 'absolute' },
  bar: { borderRadius: 5 },
  stub: { height: STUB, borderRadius: 2 },
  stubText: { left: -6, right: -6 },
  flip: { transform: [{ scaleY: -1 }] },
  fillAll: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  outline: { borderWidth: OUTLINE, borderRadius: 7 },
  labels: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  // Labels may be wider than a thin bar's column (month view): centred on it, overflowing both sides.
  labelSlot: { flex: 1, height: LABEL_ROW },
  // maxWidth: react-native-web caps a one-line Text at 100 % of its slot (10 px in a month): "1.."
  labelText: { position: 'absolute', width: 48, maxWidth: 48, left: '50%', marginLeft: -24 },
});
