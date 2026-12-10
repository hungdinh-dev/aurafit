import { useEffect } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';

export type PulseProps = { style?: StyleProp<ViewStyle> };

export const PULSE_MS = 1400;

// One shared driver, so every placeholder on screen breathes in step (iOS "redacted" look).
const driver = new Animated.Value(0);
const opacity = driver.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.4, 1] });
let users = 0;
let loop: Animated.CompositeAnimation | null = null;

function retain() {
  users += 1;
  if (users > 1) return;
  driver.setValue(0);
  loop = Animated.loop(
    Animated.timing(driver, { toValue: 1, duration: PULSE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
  );
  loop.start();
}

function release() {
  users -= 1;
  if (users > 0) return;
  loop?.stop();
  loop = null;
}

/** A placeholder block that fades in and out while content loads (see Skeleton.tsx). */
export function Pulse({ style }: PulseProps) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    retain();
    return release;
  }, [reduced]);
  return <Animated.View style={[style, reduced ? null : { opacity }]} />;
}
