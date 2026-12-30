/**
 * UI-04 scroll pickers – iPhone-style wheels: `WheelPicker` (any number columns), `TimeWheel`
 * (hour | minute, 5-minute steps) and `DurationWheel` (min : sec, seconds 0/15/30/45).
 * Each column scrolls with snapping (native `snapToInterval`, web CSS scroll-snap – see
 * `SnapScroller`), ticks a selection haptic per detent, and is an `adjustable` element
 * (VoiceOver swipe up/down, web arrow keys). A tap on a row moves it to the centre.
 */
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, type KeyDownEvent, type StyleProp, type ViewStyle } from 'react-native';

import {
  joinMinutes,
  joinSeconds,
  middleLap,
  nearestIndex,
  nearestLap,
  pad2,
  splitMinutes,
  splitSeconds,
  stepValues,
  valueAt,
  wheelLaps,
  wheelRowStyle,
} from './pickerMath';
import { SnapScroller } from './SnapScroller';
import { Text } from './Text';
import { ROUNDED_FONT } from './theme';
import { useTheme } from './useTheme';

const ROW = 40;
const IS_WEB = Platform.OS === 'web';
const DEFAULT_COLUMN_WIDTH = 76;

export type WheelColumn = {
  values: readonly number[];
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  /** Name of the column for VoiceOver / screen readers (already translated), e.g. "Giờ bắt đầu, giờ". */
  accessibilityLabel: string;
  /** Column width in points (default 76; the rest wheel uses 44). */
  width?: number;
  /** Goes round: the first value follows the last (hours, minutes). */
  loop?: boolean;
};

export type WheelPickerProps = {
  columns: WheelColumn[];
  /** Visible rows (default 5). */
  rows?: 3 | 5;
  /** Text between columns, e.g. ":". */
  separator?: string;
  style?: StyleProp<ViewStyle>;
};

/** Multi-column scroll wheel with a centre band. */
export function WheelPicker({ columns, rows = 5, separator, style }: WheelPickerProps) {
  const { colors } = useTheme();
  const height = rows * ROW;
  return (
    <View style={[styles.wheel, { height }, style]}>
      <View
        pointerEvents="none"
        style={[styles.band, { top: ((rows - 1) / 2) * ROW, height: ROW, backgroundColor: colors.fill }]}
      />
      {columns.map((column, i) => (
        <View key={i} style={styles.columnRow}>
          {i > 0 && separator ? (
            <Text variant="metric" style={styles.separator} accessibilityElementsHidden importantForAccessibility="no">
              {separator}
            </Text>
          ) : null}
          <WheelColumnView column={column} rows={rows} />
        </View>
      ))}
    </View>
  );
}

function WheelColumnView({ column, rows }: { column: WheelColumn; rows: number }) {
  const { values, value, onChange, accessibilityLabel } = column;
  const format = column.format ?? String;
  const width = column.width ?? DEFAULT_COLUMN_WIDTH;
  const index = nearestIndex(values, value);
  const laps = column.loop ? wheelLaps(values.length) : 1;
  const [turnedTo, setTurnedTo] = useState(() => middleLap(index, values.length, laps));
  /** Row of the value among all laps: a value set from outside is reached the short way round. */
  const row = laps > 1 ? nearestLap(turnedTo, index, values.length, laps) : index;
  const pick = (i: number) => {
    if (laps > 1) setTurnedTo(i);
    const next = valueAt(values, laps > 1 ? i % values.length : i);
    if (next !== value) onChange(next);
  };
  // The same function on every render, so that turning the wheel only draws the rows that change.
  const latestPick = useRef(pick);
  useEffect(() => {
    latestPick.current = pick;
  });
  const onPick = useCallback((i: number) => latestPick.current(i), []);
  const count = values.length * laps;
  // A key held down never lets the wheel rest: go on from the other end of the laps.
  const nudge = (delta: number) => pick(laps > 1 ? (row + delta + count) % count : row + delta);
  const onKeyDown = (e: KeyDownEvent) => {
    const moves: Record<string, () => void> = {
      ArrowUp: () => nudge(-1),
      ArrowDown: () => nudge(1),
      PageUp: () => nudge(-5),
      PageDown: () => nudge(5),
      Home: () => nudge(-index),
      End: () => nudge(values.length - 1 - index),
    };
    const move = moves[e.nativeEvent.key];
    if (!move) return;
    e.preventDefault();
    move();
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      aria-valuenow={value}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuetext={format(value)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      tabIndex={IS_WEB ? 0 : undefined}
      onKeyDown={IS_WEB ? onKeyDown : undefined}
      style={{ width }}>
      <SnapScroller
        count={count}
        period={laps > 1 ? values.length : undefined}
        itemSize={ROW}
        viewport={rows * ROW}
        cross={width}
        index={row}
        onIndexChange={pick}
        renderItem={(i) => (
          <WheelRow
            row={i}
            text={format(valueAt(values, i % values.length))}
            // Every row further out looks the same.
            distance={Math.min(2, Math.abs(i - row))}
            onPick={onPick}
          />
        )}
      />
    </View>
  );
}

const WheelRow = memo(function WheelRow({
  row,
  text,
  distance,
  onPick,
}: {
  row: number;
  text: string;
  distance: number;
  onPick: (row: number) => void;
}) {
  const look = wheelRowStyle(distance);
  return (
    <Pressable accessible={false} focusable={false} onPress={() => onPick(row)} style={styles.row}>
      <Text
        variant="metric"
        maxFontSizeMultiplier={1.2}
        style={[styles.rowText, { fontSize: look.fontSize, fontWeight: look.bold ? '600' : '400', opacity: look.opacity }]}>
        {text}
      </Text>
    </Pressable>
  );
});

export type TimeWheelProps = {
  /** Minutes of the day (0–1439). */
  value: number;
  onChange: (minutesOfDay: number) => void;
  /** Minute step (default 5). */
  step?: number;
  /** Name of the control (already translated), e.g. "Giờ bắt đầu". */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

const HOURS = stepValues(0, 23, 1);

/** Hour | minute wheel, minutes in `step` (5) steps. */
export function TimeWheel({ value, onChange, step = 5, accessibilityLabel, style }: TimeWheelProps) {
  const { t } = useTranslation('common');
  const minutes = stepValues(0, 59, step > 0 ? step : 5);
  const { hour, minute } = splitMinutes(value, step);
  return (
    <WheelPicker
      rows={5}
      separator=":"
      style={style}
      columns={[
        {
          values: HOURS,
          value: hour,
          onChange: (h) => onChange(joinMinutes(h, minute)),
          format: pad2,
          accessibilityLabel: `${accessibilityLabel}, ${t('picker.hour')}`,
        },
        {
          values: minutes,
          value: minute,
          onChange: (m) => onChange(joinMinutes(hour, m)),
          format: pad2,
          accessibilityLabel: `${accessibilityLabel}, ${t('picker.minute')}`,
        },
      ]}
    />
  );
}

export type DurationWheelProps = {
  valueSec: number;
  onChange: (sec: number) => void;
  /** Longest duration (default 600 s = 10:00). */
  maxSec?: number;
  /** Shortest duration (default 0). */
  minSec?: number;
  /** Second step (default 15 → 0/15/30/45). */
  secondStep?: number;
  /** Visible rows (default 3, the rest card of boards 31b / L3b). */
  rows?: 3 | 5;
  /** Name of the control (already translated), e.g. "Nghỉ sau hiệp". */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

/** Minutes : seconds wheel (rest timer). */
export function DurationWheel({
  valueSec,
  onChange,
  maxSec = 600,
  minSec = 0,
  secondStep = 15,
  rows = 3,
  accessibilityLabel,
  style,
}: DurationWheelProps) {
  const { t } = useTranslation('common');
  const step = secondStep > 0 ? secondStep : 15;
  const minuteValues = stepValues(0, Math.max(0, Math.floor(maxSec / 60)), 1);
  const secondValues = stepValues(0, 59, step);
  const { minutes, seconds } = splitSeconds(Math.min(maxSec, Math.max(minSec, valueSec)), step);
  const set = (m: number, s: number) => {
    const next = joinSeconds(m, s, minSec, maxSec);
    if (next !== valueSec) onChange(next);
  };
  return (
    <WheelPicker
      rows={rows}
      separator=":"
      style={style}
      columns={[
        {
          values: minuteValues,
          value: minutes,
          onChange: (m) => set(m, seconds),
          width: 44,
          accessibilityLabel: `${accessibilityLabel}, ${t('picker.minute')}`,
        },
        {
          values: secondValues,
          value: seconds,
          onChange: (s) => set(minutes, s),
          format: pad2,
          width: 44,
          accessibilityLabel: `${accessibilityLabel}, ${t('picker.second')}`,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  wheel: { position: 'relative', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  band: { position: 'absolute', left: 0, right: 0, borderRadius: 12 },
  columnRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  separator: { fontSize: 22, lineHeight: ROW, fontWeight: '600', fontFamily: ROUNDED_FONT },
  row: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  rowText: { lineHeight: ROW, textAlign: 'center' },
});
