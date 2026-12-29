import { useEffect, useState } from 'react';
import { Animated, Easing, type ScrollViewInstance, type ScrollViewProps, type ViewProps } from 'react-native';

import { EASE_OUT, ENTER_DURATION_MS, ENTER_LIFT } from './motionTokens';
import { useReducedMotion } from './reducedMotion';

export type EnterProps = {
  /** Play the entrance (default true). */
  enter?: boolean;
};

const EASING = Easing.bezier(...EASE_OUT);

/**
 * Native entrance of a screen's content (used by `Screen`): the whole content fades in and lifts
 * 10 pt once, on the native driver. No wrapper view is added, so layouts are unchanged. (Web staggers
 * each block instead – ScreenEnter.web.tsx.)
 */
function useEnterStyle(enter: boolean) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(enter ? 0 : 1));
  useEffect(() => {
    if (!enter || reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, { toValue: 1, duration: ENTER_DURATION_MS, easing: EASING, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [enter, progress, reduced]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [ENTER_LIFT, 0] });
  return { opacity: progress, transform: [{ translateY }] };
}

export function EnterScrollView({ enter = true, style, ...rest }: ScrollViewProps & EnterProps & { ref?: React.Ref<ScrollViewInstance> }) {
  const motionStyle = useEnterStyle(enter);
  return <Animated.ScrollView {...rest} style={[style, motionStyle]} />;
}

export function EnterView({ enter = true, style, ...rest }: ViewProps & EnterProps) {
  const motionStyle = useEnterStyle(enter);
  return <Animated.View {...rest} style={[style, motionStyle]} />;
}
