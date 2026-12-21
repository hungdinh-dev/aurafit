/**
 * UI-04 rep strip: a horizontal strip of numbers you swipe (snapping per rep). The selected number is
 * big in the centre with an accent underline, the target range is a tinted band, and a dot marks last
 * time's reps. An `adjustable` element (VoiceOver swipe up/down, web arrow keys); a tap on a number
 * selects it.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type KeyDownEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { bandPosition, nearestIndex, stepValues, valueAt } from './pickerMath';
import { SnapScroller } from './SnapScroller';
import { Text } from './Text';
import { radii } from './theme';
import { useTheme } from './useTheme';

const ITEM = 40;
const HEIGHT = 60;
const IS_WEB = Platform.OS === 'web';

export type RepStripProps = {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  /** Target range shown as a tinted band (e.g. 8–12). */
  targetMin?: number;
  targetMax?: number;
  /** Last time's reps (dot under the number). */
  last?: number | null;
  /** Name of the control (already translated), e.g. "Số rep". */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

export function RepStrip({ value, onChange, min, max, targetMin, targetMax, last, accessibilityLabel, style }: RepStripProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  const [width, setWidth] = useState(0);
  const values = stepValues(Math.round(min), Math.round(Math.max(min, max)), 1);
  const index = nearestIndex(values, value);
  const hasTarget = targetMin !== undefined && targetMax !== undefined;

  const pick = (i: number) => {
    const next = valueAt(values, i);
    if (next !== value) onChange(next);
  };
  const nudge = (delta: number) => pick(index + delta);
  const onKeyDown = (e: KeyDownEvent) => {
    const moves: Record<string, () => void> = {
      ArrowRight: () => nudge(1),
      ArrowUp: () => nudge(1),
      ArrowLeft: () => nudge(-1),
      ArrowDown: () => nudge(-1),
      PageUp: () => nudge(5),
      PageDown: () => nudge(-5),
      Home: () => pick(0),
      End: () => pick(values.length - 1),
    };
    const move = moves[e.nativeEvent.key];
    if (!move) return;
    e.preventDefault();
    move();
  };
  const valueText = hasTarget ? `${value} · ${t('picker.target', { min: targetMin, max: targetMax })}` : String(value);

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      aria-valuenow={value}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuetext={valueText}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      tabIndex={IS_WEB ? 0 : undefined}
      onKeyDown={IS_WEB ? onKeyDown : undefined}
      style={[styles.root, style]}>
      {width > 0 ? (
        <SnapScroller
          horizontal
          count={values.length}
          itemSize={ITEM}
          viewport={width}
          cross={HEIGHT}
          index={index}
          onIndexChange={pick}
          renderItem={(i) => {
            const v = valueAt(values, i);
            const selected = i === index;
            const band = bandPosition(v, targetMin, targetMax);
            const inBand = band !== 'none';
            const distance = Math.abs(i - index);
            const fade = distance <= 3 ? 1 : Math.max(0.2, 1 - (distance - 3) * 0.3);
            return (
              <Pressable accessible={false} focusable={false} onPress={() => pick(i)} style={styles.item}>
                <View
                  style={[
                    styles.cell,
                    inBand ? { backgroundColor: colors.tintSoft } : null,
                    band === 'start' || band === 'only' ? styles.bandStart : null,
                    band === 'end' || band === 'only' ? styles.bandEnd : null,
                  ]}>
                  <Text
                    variant="metric"
                    maxFontSizeMultiplier={1.1}
                    color={selected ? 'label' : inBand ? colors.tintText : 'tertiary'}
                    style={[
                      styles.number,
                      { fontSize: selected ? 30 : 17, fontWeight: selected ? '700' : '500', opacity: selected ? 1 : fade },
                    ]}>
                    {String(v)}
                  </Text>
                  <View style={[styles.dot, { backgroundColor: colors.secondaryLabel, opacity: v === last ? 1 : 0 }]} />
                  {selected ? <View style={[styles.underline, { backgroundColor: colors.tint }]} /> : null}
                </View>
              </Pressable>
            );
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HEIGHT, justifyContent: 'center' },
  item: { width: ITEM, height: HEIGHT },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  bandStart: { borderTopLeftRadius: radii.tile, borderBottomLeftRadius: radii.tile },
  bandEnd: { borderTopRightRadius: radii.tile, borderBottomRightRadius: radii.tile },
  number: { lineHeight: 34, textAlign: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  underline: { position: 'absolute', left: 6, right: 6, bottom: 0, height: 3, borderRadius: 2 },
});
