/**
 * Web build of `Pulse` – a CSS animation instead of Animated, so the browser runs it off the JS
 * thread and Reanimated stays out of the web bundle. A negative delay taken from the wall clock puts
 * every block in the same phase, wherever it mounted.
 */
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { PulseProps } from './Pulse';
import { prefersReducedMotionNow } from './reducedMotion';

export type { PulseProps };

export const PULSE_MS = 1400;

export function Pulse({ style }: PulseProps) {
  const [phase] = useState(() => (prefersReducedMotionNow() ? null : -(Date.now() % PULSE_MS)));
  return <View style={[style, phase === null ? null : [styles.pulse, { animationDelay: `${phase}ms` } as ViewStyle]]} />;
}

const styles = StyleSheet.create({
  pulse: {
    animationKeyframes: [{ '0%': { opacity: 1 }, '50%': { opacity: 0.4 }, '100%': { opacity: 1 } }],
    animationDuration: `${PULSE_MS}ms`,
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  } as unknown as ViewStyle,
});
