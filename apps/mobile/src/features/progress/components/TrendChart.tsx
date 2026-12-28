/**
 * Touchable line chart (WRK-43): tap or slide sideways to pick a point; the picked one has a halo
 * and a line down to its date. Points are spaced by real days, so a break in training shows.
 */
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type KeyDownEvent, type ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { DrawLine, Text, haptics, useTheme } from '@/ui';

import { dateXs, gridTicks, labelIndexes, nearestIndex } from '../trendChart';

const HEIGHT = 176;
const TOP = 14;
const BOTTOM = 10;
/** Room for the value labels on the left and for the halo on the right. */
const LEFT = 56;
const RIGHT = 16;
const LABEL_WIDTH = 60;
const IS_WEB = Platform.OS === 'web';

export interface TrendChartPoint {
  /** Local date: place on the time axis and key. */
  date: string;
  value: number;
}

export function TrendChart({
  points,
  selected,
  onSelect,
  formatY,
  formatX,
  minStep,
  accessibilityLabel,
  valueText,
}: {
  points: readonly TrendChartPoint[];
  selected: number;
  onSelect: (index: number) => void;
  formatY: (value: number) => string;
  formatX: (date: string) => string;
  /** Smallest gridline step (kg, reps, s). */
  minStep?: number;
  accessibilityLabel: string;
  /** Spoken text of the picked point. */
  valueText: string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);
  const drag = useRef<{ x: number; pageX: number; index: number } | null>(null);

  const ticks = gridTicks(points.map((p) => p.value), minStep);
  const min = ticks[0] ?? 0;
  const max = ticks[ticks.length - 1] ?? 1;
  const xs = dateXs(points.map((p) => p.date), LEFT + 8, Math.max(LEFT + 9, width - RIGHT));
  const y = (v: number) => TOP + (1 - (v - min) / Math.max(0.001, max - min)) * (HEIGHT - TOP - BOTTOM);
  const line = points.map((p, i) => ({ x: xs[i]!, y: y(p.value) }));
  const active = line[selected];
  const last = points.length - 1;

  const pick = (index: number, from: number) => {
    if (index < 0 || index === from) return;
    haptics.selection();
    onSelect(index);
  };
  const onGrant = (e: GestureResponderEvent) => {
    const { locationX, pageX } = e.nativeEvent;
    const index = nearestIndex(xs, locationX);
    pick(index, selected);
    drag.current = { x: locationX, pageX, index };
  };
  const onMove = (e: GestureResponderEvent) => {
    const d = drag.current;
    if (!d) return;
    const index = nearestIndex(xs, d.x + e.nativeEvent.pageX - d.pageX);
    pick(index, d.index);
    d.index = index;
  };
  const onEnd = () => {
    drag.current = null;
  };
  const step = (by: number) => pick(Math.min(last, Math.max(0, selected + by)), selected);
  const onKeyDown = (e: KeyDownEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.nativeEvent.key];
    if (!by) return;
    e.preventDefault();
    step(by);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, last)}
      aria-valuenow={selected}
      aria-valuetext={valueText}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      tabIndex={IS_WEB ? 0 : undefined}
      onKeyDown={IS_WEB ? onKeyDown : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.root, IS_WEB ? styles.noOutline : null]}>
      {width > 0 && active ? (
        <>
          <Svg width={width} height={HEIGHT}>
            {ticks.map((v) => (
              <Line key={v} x1={LEFT} x2={width} y1={y(v)} y2={y(v)} stroke={colors.separator} strokeWidth={1} />
            ))}
            <Line x1={active.x} x2={active.x} y1={active.y} y2={HEIGHT} stroke={colors.tint} strokeWidth={1.5} opacity={0.6} />
            {line.length > 1 ? <DrawLine points={line} stroke={colors.tint} strokeWidth={2.5} /> : null}
            {line.map((p, i) =>
              i === selected ? null : <Circle key={points[i]!.date} cx={p.x} cy={p.y} r={line.length > 30 ? 2.5 : 4} fill={colors.tint} />
            )}
            <Circle cx={active.x} cy={active.y} r={focused ? 12 : 10} fill={colors.tint} opacity={0.28} />
            <Circle cx={active.x} cy={active.y} r={5.5} fill={colors.tint} />
          </Svg>
          {ticks.map((v) => (
            <Text key={v} variant="caption" color="secondary" numberOfLines={1} style={[styles.yLabel, { top: y(v) - 8 }]}>
              {formatY(v)}
            </Text>
          ))}
          {labelIndexes(xs, LABEL_WIDTH).map((i) => (
            <Text
              key={points[i]!.date}
              variant="caption"
              color="secondary"
              align="center"
              numberOfLines={1}
              style={[styles.xLabel, { left: Math.min(width - LABEL_WIDTH, xs[i]! - LABEL_WIDTH / 2) }]}>
              {formatX(points[i]!.date)}
            </Text>
          ))}
        </>
      ) : null}
      {/* One touch layer without children: its own coordinates locate the press. Vertical pans still scroll the page. */}
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onEnd}
        onResponderTerminate={onEnd}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[StyleSheet.absoluteFill, IS_WEB ? styles.webTouch : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HEIGHT + 22 },
  yLabel: { position: 'absolute', left: 0, width: LEFT - 6 },
  xLabel: { position: 'absolute', top: HEIGHT + 4, width: LABEL_WIDTH },
  noOutline: { outlineWidth: 0 },
  webTouch: { cursor: 'pointer', touchAction: 'pan-y', userSelect: 'none' } as unknown as ViewStyle,
});
