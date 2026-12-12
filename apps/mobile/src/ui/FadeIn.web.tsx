/** Web build of `FadeIn` – a CSS animation (no Animated/Reanimated in the web bundle). */
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { FadeInProps } from './FadeIn';
import { prefersReducedMotionNow } from './reducedMotion';
import { motion } from './theme';

export type { FadeInProps };

export function FadeIn({ delay = 0, style, children, ...rest }: FadeInProps) {
  const [animate] = useState(() => !prefersReducedMotionNow());
  return (
    <View
      {...rest}
      style={[style, animate ? [styles.fade, delay ? ({ animationDelay: `${delay}ms` } as ViewStyle) : null] : null]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    // Keyframe transforms must be strings: react-native-web drops the array form inside keyframes.
    animationKeyframes: [
      { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
    ],
    animationDuration: `${motion.duration}ms`,
    animationTimingFunction: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
    animationFillMode: 'both',
  } as unknown as ViewStyle,
});
