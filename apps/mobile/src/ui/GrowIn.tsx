import { useEffect, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { EASE_OUT, GROW_DURATION_MS } from './motionTokens';
import { useReducedMotion } from './reducedMotion';

export type GrowInProps = Omit<ViewProps, 'style'> & {
  /** Edge the child grows from: chart bars from the bottom, progress fills from the left. */
  from?: 'bottom' | 'left';
  /** ms before it starts – stagger bars with `staggerDelay(i)`. */
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** A scale of exactly 0 is a singular transform on iOS; start just above it. */
const START_SCALE = 0.001;
const EASING = Easing.bezier(...EASE_OUT);

/** Grows its child from one edge on mount (bars, fills, heat cells). Layout is unchanged; Reduce Motion aware. */
export function GrowIn({ from = 'bottom', delay = 0, duration = GROW_DURATION_MS, style, children, ...rest }: GrowInProps) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(START_SCALE));
  useEffect(() => {
    if (reduced) {
      scale.setValue(1);
      return;
    }
    const grow = Animated.timing(scale, { toValue: 1, duration, delay, easing: EASING, useNativeDriver: true });
    grow.start();
    return () => grow.stop();
  }, [delay, duration, reduced, scale]);
  const transform = from === 'bottom' ? [{ scaleY: scale }] : [{ scaleX: scale }];
  return (
    <Animated.View {...rest} style={[style, { transform, transformOrigin: from === 'bottom' ? 'bottom' : 'left' }]}>
      {children}
    </Animated.View>
  );
}
