import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { EASE_OUT, ROLL_DIGIT_STAGGER_MS, ROLL_DURATION_MS } from './motionTokens';
import { useReducedMotion } from './reducedMotion';
import { splitRolling } from './rollingDigits';
import { Text, type TextProps } from './Text';
import type { TextVariant } from './theme';

export type RollingNumberProps = {
  /** The value already formatted for display ("1.790", "−954", "17,6"). Digits roll; other characters stay. */
  value: string;
  variant?: TextVariant;
  color?: TextProps['color'];
  weight?: TextProps['weight'];
  /** ms before the first roll (mount only; later changes roll at once). Stagger with `staggerDelay(i)`. */
  delay?: number;
  /** Read by screen readers instead of `value` (e.g. "1.790 kilocalories"). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
};

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const EASING = Easing.bezier(...EASE_OUT);

/**
 * Odometer number: each digit rolls from 0 on mount and to its new value when `value` changes
 * (WRK-25 FR-6). The settled number is plain text per character (no strip in the tree), Reduce Motion
 * shows it at once, and screen readers get one label for the whole value.
 */
export function RollingNumber({
  value,
  variant = 'body',
  color,
  weight,
  delay = 0,
  accessibilityLabel,
  style,
  textStyle,
  testID,
}: RollingNumberProps) {
  const reduced = useReducedMotion();
  const text = { variant, color, weight, style: [styles.tabular, textStyle] } as const;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? value}
      style={[styles.row, style]}>
      {splitRolling(value).map((c) =>
        c.digit === null ? (
          <Text key={c.key} {...text}>
            {c.char}
          </Text>
        ) : (
          <DigitColumn
            key={c.key}
            digit={c.digit}
            delay={delay + c.order * ROLL_DIGIT_STAGGER_MS}
            reduced={reduced}
            text={text}
          />
        ),
      )}
    </View>
  );
}

type ColumnText = { variant: TextVariant; color?: TextProps['color']; weight?: TextProps['weight']; style: StyleProp<TextStyle> };

function DigitColumn({ digit, delay, reduced, text }: { digit: number; delay: number; reduced: boolean; text: ColumnText }) {
  // Height of one line, measured on the settled glyph (Dynamic Type and the app text size change it).
  const [lineHeight, setLineHeight] = useState(0);
  const [position] = useState(() => new Animated.Value(0));
  // The digit the strip last came to rest on; while it differs from `digit` the strip is shown.
  const [settled, setSettled] = useState(0);
  const firstRoll = useRef(true);

  useEffect(() => {
    if (reduced) {
      position.setValue(digit);
      return;
    }
    if (lineHeight === 0) return;
    const wait = firstRoll.current ? delay : 0;
    firstRoll.current = false;
    const roll = Animated.timing(position, {
      toValue: digit,
      duration: ROLL_DURATION_MS,
      delay: wait,
      easing: EASING,
      useNativeDriver: true,
    });
    roll.start(({ finished }) => {
      if (finished) setSettled(digit);
    });
    return () => roll.stop();
  }, [digit, delay, lineHeight, position, reduced]);

  const rolling = !reduced && digit !== settled;
  const translateY = position.interpolate({ inputRange: [0, 9], outputRange: [0, -9 * lineHeight] });

  return (
    <View style={styles.column}>
      <Text
        {...text}
        onLayout={(e: LayoutChangeEvent) => setLineHeight(e.nativeEvent.layout.height)}
        style={[text.style, rolling ? styles.hidden : null]}>
        {String(digit)}
      </Text>
      {rolling ? (
        <Animated.View style={[styles.strip, { transform: [{ translateY }] }]}>
          {DIGITS.map((d) => (
            <Text key={d} {...text} align="center">
              {String(d)}
            </Text>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  column: { overflow: 'hidden' },
  strip: { position: 'absolute', top: 0, left: -2, right: -2 },
  hidden: { opacity: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
