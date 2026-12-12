/**
 * Web build of `RollingNumber` – CSS transitions instead of Animated, so the roll runs on the
 * compositor. The strip moves by a percentage of its own height (10 equal lines), so no measuring is
 * needed at any text size. Reduced motion: plain text from the first frame.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { RollingNumberProps } from './RollingNumber';
import { cssBezier, EASE_OUT, ROLL_DIGIT_STAGGER_MS, ROLL_DURATION_MS } from './motionTokens';
import { prefersReducedMotionNow } from './reducedMotion';
import { splitRolling } from './rollingDigits';
import { Text, type TextProps } from './Text';
import type { TextVariant } from './theme';

export type { RollingNumberProps };

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** Extra wait after the transition before the strip is swapped for plain text (one frame or two). */
const SETTLE_SLACK_MS = 40;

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
  const [animate] = useState(() => !prefersReducedMotionNow());
  const text = { variant, color, weight, style: [styles.tabular, textStyle] } as const;
  return (
    <View testID={testID} style={[styles.row, style]}>
      {/* Screen readers and copy/paste get the whole value once; the moving glyphs are hidden. */}
      <Text style={styles.srOnly}>{accessibilityLabel ?? value}</Text>
      <View aria-hidden style={styles.row}>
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
              animate={animate}
              text={text}
            />
          ),
        )}
      </View>
    </View>
  );
}

type ColumnText = {
  variant: TextVariant;
  color?: TextProps['color'];
  weight?: TextProps['weight'];
  style: StyleProp<TextStyle>;
};

function DigitColumn({ digit, delay, animate, text }: { digit: number; delay: number; animate: boolean; text: ColumnText }) {
  // Where the strip sits (it starts at 0 and moves two frames after mount, so the browser has styled 0 first).
  const [shown, setShown] = useState(0);
  const [wait, setWait] = useState(0);
  // The digit the strip last came to rest on; while it differs from `digit` the strip is shown.
  const [settled, setSettled] = useState(animate ? 0 : digit);
  const firstRoll = useRef(true);

  useEffect(() => {
    if (!animate) return;
    const nextWait = firstRoll.current ? delay : 0;
    firstRoll.current = false;
    let second = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setWait(nextWait);
        setShown(digit);
        timer = setTimeout(() => setSettled(digit), nextWait + ROLL_DURATION_MS + SETTLE_SLACK_MS);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      if (timer) clearTimeout(timer);
    };
  }, [animate, delay, digit]);

  const rolling = animate && digit !== settled;

  return (
    <View style={styles.column}>
      <Text {...text} style={[text.style, rolling ? styles.hidden : null]}>
        {String(digit)}
      </Text>
      {rolling ? (
        <View
          style={[
            styles.strip,
            { transform: [{ translateY: `${-shown * 10}%` as `${number}%` }] },
            { transitionDelay: `${wait}ms` } as unknown as ViewStyle,
          ]}>
          {DIGITS.map((d) => (
            <Text key={d} {...text} align="center">
              {String(d)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  column: { overflow: 'hidden' },
  strip: {
    position: 'absolute',
    top: 0,
    left: -2,
    right: -2,
    transitionProperty: 'transform',
    transitionDuration: `${ROLL_DURATION_MS}ms`,
    transitionTimingFunction: cssBezier(EASE_OUT),
  } as unknown as ViewStyle,
  hidden: { opacity: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
