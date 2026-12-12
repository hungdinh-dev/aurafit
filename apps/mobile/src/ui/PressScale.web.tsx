/** Web build of `PressScale` – a CSS transform transition on Pressable's pressed state (no Animated). */
import { useState } from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';

import type { PressScaleProps } from './PressScale';
import { cssBezier, EASE_OUT, PRESS_OUT_MS, PRESS_SCALE } from './motionTokens';
import { prefersReducedMotionNow } from './reducedMotion';

export type { PressScaleProps };

export function PressScale({ scaleTo = PRESS_SCALE, style, pressedStyle, children, ...rest }: PressScaleProps) {
  const [animate] = useState(() => !prefersReducedMotionNow());
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        style,
        pressed ? pressedStyle : null,
        animate ? [styles.transition, { transform: [{ scale: pressed ? scaleTo : 1 }] }] : null,
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  transition: {
    transitionProperty: 'transform, opacity',
    transitionDuration: `${PRESS_OUT_MS}ms`,
    transitionTimingFunction: cssBezier(EASE_OUT),
  } as unknown as ViewStyle,
});
