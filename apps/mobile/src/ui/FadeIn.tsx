import { useEffect, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';
import { motion } from './theme';

export type FadeInProps = Omit<ViewProps, 'style'> & {
  /** ms before the fade starts – stagger lists with `index * 40`. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Fades its children in and lifts them 8 pt on mount (content that replaces a skeleton, overlays). */
export function FadeIn({ delay = 0, style, children, ...rest }: FadeInProps) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: motion.duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, delay]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return (
    <Animated.View {...rest} style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
