/**
 * Small charts of the Train tab v2 (WRK-25): bars that grow in (`GrowIn`) and lines that draw
 * themselves (`DrawLine`). Pictures for screen readers: the caller passes one label with the values.
 */
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { DrawLine, FadeIn, GrowIn, Text, staggerDelay, useTheme, type DrawPoint } from '@/ui';

export interface BarDatum {
  key: string;
  value: number;
  /** Under the bar ("16/11"). */
  label?: string;
  /** Above the bar ("94"). */
  top?: string;
  color?: string;
}

/** ms after the sheet starts opening before bars / lines move (sheet open = 550 ms). */
const CHART_DELAY = 280;

export function SheetBars({
  bars,
  height = 120,
  gap = 8,
  radius = 8,
  axis,
  accessibilityLabel,
}: {
  bars: readonly BarDatum[];
  /** Height of the tallest bar area (labels are extra). */
  height?: number;
  gap?: number;
  radius?: number;
  /** Instead of per-bar labels: first, middle and last label in one row (many thin bars). */
  axis?: readonly [string, string, string];
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...bars.map((b) => b.value));
  const many = bars.length > 10;
  const step = many ? 12 : 60;
  const hasTop = bars.some((b) => b.top);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View style={[styles.bars, { gap, height: height + (hasTop ? 18 : 0) + (axis ? 0 : 16) }]}>
        {bars.map((b, i) => (
          <View key={b.key} style={styles.barCol}>
            {hasTop ? (
              <Text variant="caption" color="secondary" numberOfLines={1} style={styles.barTop}>
                {b.top ?? ''}
              </Text>
            ) : null}
            <GrowIn
              delay={CHART_DELAY + staggerDelay(i, step, 500)}
              style={{
                width: '100%',
                height: b.value > 0 ? Math.max(3, Math.round((b.value / max) * height)) : 3,
                borderRadius: radius,
                backgroundColor: b.value > 0 ? (b.color ?? colors.label) : colors.fill,
              }}
            />
            {axis ? null : (
              <Text variant="caption" color="secondary" numberOfLines={1} style={styles.barLabel}>
                {b.label ?? ''}
              </Text>
            )}
          </View>
        ))}
      </View>
      {axis ? (
        <View style={styles.axis}>
          {axis.map((a, i) => (
            <Text key={i} variant="caption" color="secondary">
              {a}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function SheetLine({
  values,
  height = 128,
  color,
  axis,
  dots = true,
  area = true,
  highlight,
  accessibilityLabel,
  delay = CHART_DELAY,
}: {
  /** One value per x step; `null` leaves a gap in the dots (the line joins the known points). */
  values: readonly (number | null)[];
  height?: number;
  color?: string;
  axis?: readonly [string, string, string];
  dots?: boolean;
  area?: boolean;
  /** Label over the highest point ("13,6 t"). */
  highlight?: (value: number) => string;
  accessibilityLabel?: string;
  delay?: number;
}) {
  const { colors } = useTheme();
  const stroke = color ?? colors.label;
  const [width, setWidth] = useState(0);
  const padX = 6;
  const padTop = highlight ? 22 : 6;
  const padBottom = 4;
  const known = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  const lo = Math.min(...known.map((p) => p.v));
  const hi = Math.max(...known.map((p) => p.v));
  const span = hi - lo || 1;
  const steps = Math.max(1, values.length - 1);
  const points: DrawPoint[] =
    width > 0
      ? known.map((p) => ({
          x: padX + (p.i * (width - 2 * padX)) / steps,
          y: padTop + (1 - (p.v - lo) / span) * (height - padTop - padBottom),
        }))
      : [];
  const top = known.reduce<{ v: number; i: number } | null>((a, p) => (!a || p.v > a.v ? p : a), null);
  const topPoint = top ? points[known.indexOf(top)] : undefined;
  const areaPath =
    points.length > 1
      ? `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')} L${points[points.length - 1]!.x.toFixed(1)} ${height} L${points[0]!.x.toFixed(1)} ${height} Z`
      : '';

  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}>
      <View style={{ height }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && points.length > 0 ? (
          <>
            {area || dots ? (
              <FadeIn delay={delay + 500} style={StyleSheet.absoluteFill}>
                <Svg width={width} height={height}>
                  {area && areaPath ? <Path d={areaPath} fill={stroke} fillOpacity={0.12} /> : null}
                  {dots
                    ? points.map((p, i) => (
                        <Circle key={i} cx={p.x} cy={p.y} r={3} fill={colors.surfaceNested} stroke={stroke} strokeWidth={1.6} />
                      ))
                    : null}
                </Svg>
              </FadeIn>
            ) : null}
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Svg width={width} height={height}>
                <DrawLine points={points} stroke={stroke} strokeWidth={2} delay={delay} />
              </Svg>
            </View>
            {highlight && top && topPoint ? (
              <FadeIn
                delay={delay + 700}
                style={[styles.highlight, { left: Math.min(width - 60, Math.max(0, topPoint.x - 30)), top: Math.max(0, topPoint.y - 22) }]}>
                <Text variant="caption" weight="600" align="center" numberOfLines={1}>
                  {highlight(top.v)}
                </Text>
              </FadeIn>
            ) : null}
          </>
        ) : null}
      </View>
      {axis ? (
        <View style={styles.axis}>
          {axis.map((a, i) => (
            <Text key={i} variant="caption" color="secondary">
              {a}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  barCol: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  barTop: { fontSize: 11, lineHeight: 14 },
  barLabel: { fontSize: 10, lineHeight: 12 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  highlight: { position: 'absolute', width: 60 },
});
