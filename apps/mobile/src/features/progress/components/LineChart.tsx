import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Polyline } from 'react-native-svg';

import { Text, spacing, useTheme } from '@/ui';

export interface LinePoint {
  key: string;
  value: number | null;
}

export interface LineSeries {
  points: readonly LinePoint[];
  color: string;
  /** Dashed secondary line (e.g. top load next to the 1RM). */
  dashed?: boolean;
}

/**
 * Line chart drawn with react-native-svg: min / max gridlines with labels, one or two series,
 * dots on every value and a larger dot on the latest. Gaps (null) are skipped.
 */
export function LineChart({
  series,
  height = 160,
  formatY,
  xLabels,
  accessibilityLabel,
}: {
  series: readonly LineSeries[];
  height?: number;
  formatY: (v: number) => string;
  /** Labels under the first and last point. */
  xLabels?: readonly [string, string];
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const values = series.flatMap((s) => s.points.flatMap((p) => (p.value === null ? [] : [p.value])));
  const count = Math.max(0, ...series.map((s) => s.points.length));
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const pad = Math.max(1, (rawMax - rawMin) * 0.12);
  const min = Math.max(0, rawMin - pad);
  const max = rawMax + pad;
  const top = 10;
  const bottom = 10;
  const left = 4;
  const right = 8;
  const x = (i: number) => (count <= 1 ? width / 2 : left + (i / (count - 1)) * (width - left - right));
  const y = (v: number) => top + (1 - (v - min) / (max - min)) * (height - top - bottom);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ gap: spacing.xs }}>
      <View style={styles.row}>
        <View onLayout={onLayout} style={{ flex: 1, height }}>
          {width > 0 && values.length > 0 ? (
            <Svg width={width} height={height}>
              {[rawMax, (rawMax + rawMin) / 2, rawMin].map((v, i) => (
                <Line
                  key={i}
                  x1={0}
                  x2={width}
                  y1={y(v)}
                  y2={y(v)}
                  stroke={colors.separator}
                  strokeWidth={1}
                  strokeDasharray={i === 1 ? '3 4' : undefined}
                />
              ))}
              {series.map((s, si) => {
                const pts = s.points.flatMap((p, i) => (p.value === null ? [] : [`${x(i)},${y(p.value)}`]));
                const lastIndex = s.points.reduce((acc, p, i) => (p.value === null ? acc : i), -1);
                return (
                  <G key={si}>
                    {pts.length > 1 ? (
                      <Polyline
                        points={pts.join(' ')}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={s.dashed ? 2 : 2.5}
                        strokeDasharray={s.dashed ? '5 4' : undefined}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ) : null}
                    {s.points.map((p, i) =>
                      p.value === null ? null : (
                        <Circle
                          key={p.key}
                          cx={x(i)}
                          cy={y(p.value)}
                          r={i === lastIndex ? 4.5 : s.dashed ? 2 : 3}
                          fill={i === lastIndex ? s.color : colors.surface}
                          stroke={s.color}
                          strokeWidth={2}
                        />
                      )
                    )}
                  </G>
                );
              })}
            </Svg>
          ) : null}
        </View>
        {values.length > 0 ? (
          <View style={[styles.yAxis, { height }]}>
            <Text variant="caption" color="secondary" style={{ position: 'absolute', top: y(rawMax) - 8 }}>
              {formatY(rawMax)}
            </Text>
            {rawMax !== rawMin ? (
              <Text variant="caption" color="secondary" style={{ position: 'absolute', top: y(rawMin) - 8 }}>
                {formatY(rawMin)}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {xLabels ? (
        <View style={styles.xLabels}>
          <Text variant="caption" color="secondary">
            {xLabels[0]}
          </Text>
          <Text variant="caption" color="secondary">
            {xLabels[1]}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Tiny trend line for list rows. */
export function Sparkline({ values, color, width = 64, height = 26 }: { values: readonly number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.001, max - min);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (width - 4) + 2},${2 + (1 - (v - min) / span) * (height - 4)}`);
  return (
    <View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
  yAxis: { width: 52 },
  xLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 56 },
});
