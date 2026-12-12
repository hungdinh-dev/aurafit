import { useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { EASE_OUT, PRESS_IN_MS, PRESS_OUT_MS, PRESS_SCALE } from './motionTokens';
import { useReducedMotion } from './reducedMotion';

export type PressScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  /** Scale while held (default 0.97). */
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  /** Extra style while pressed (e.g. `{ opacity: 0.7 }`). */
  pressedStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const EASING = Easing.bezier(...EASE_OUT);

/**
 * Pressable that sinks slightly while held and springs back on release (WRK-25 FR-6). Same props as
 * `Pressable`, except `style` is static and the pressed look goes in `pressedStyle`. Reduce Motion: no scale.
 */
export function PressScale({
  scaleTo = PRESS_SCALE,
  style,
  pressedStyle,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...rest
}: PressScaleProps) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [pressed, setPressed] = useState(false);

  const to = (value: number, duration: number) =>
    Animated.timing(scale, { toValue: value, duration, easing: EASING, useNativeDriver: true }).start();

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        if (!reduced) to(scaleTo, PRESS_IN_MS);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        if (!reduced) to(1, PRESS_OUT_MS);
        onPressOut?.(e);
      }}
      style={[style, pressed ? pressedStyle : null, { transform: [{ scale }] }]}>
      {children}
    </AnimatedPressable>
  );
}
