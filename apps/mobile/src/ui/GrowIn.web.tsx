/** Web build of `GrowIn` – a CSS animation (compositor-only `transform`), off with `prefers-reduced-motion`. */
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { GrowInProps } from './GrowIn';
import { cssBezier, EASE_OUT, GROW_DURATION_MS } from './motionTokens';
import { prefersReducedMotionNow } from './reducedMotion';

export type { GrowInProps };

export function GrowIn({ from = 'bottom', delay = 0, duration = GROW_DURATION_MS, style, children, ...rest }: GrowInProps) {
  const [animate] = useState(() => !prefersReducedMotionNow());
  return (
    <View
      {...rest}
      style={[
        style,
        animate
          ? [
              from === 'bottom' ? styles.fromBottom : styles.fromLeft,
              { animationDuration: `${duration}ms`, animationDelay: `${delay}ms` } as unknown as ViewStyle,
            ]
          : null,
      ]}>
      {children}
    </View>
  );
}

// `backwards`: the start frame holds during the delay, and the element's own style applies afterwards.
const styles = StyleSheet.create({
  fromBottom: {
    transformOrigin: 'bottom',
    // Keyframe transforms must be strings: react-native-web drops the array form inside keyframes.
    animationKeyframes: [{ '0%': { transform: 'scaleY(0)' }, '100%': { transform: 'scaleY(1)' } }],
    animationTimingFunction: cssBezier(EASE_OUT),
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
  fromLeft: {
    transformOrigin: 'left',
    animationKeyframes: [{ '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } }],
    animationTimingFunction: cssBezier(EASE_OUT),
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
});
