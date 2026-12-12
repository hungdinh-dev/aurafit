import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { Polyline } from 'react-native-svg';

import { drawDash, polylinePoints, type DrawPoint } from './drawPath';
import { DRAW_DURATION_MS, EASE_OUT } from './motionTokens';
import { useReducedMotion } from './reducedMotion';

export type { DrawPoint };

export type DrawLineProps = {
  /** Points in the parent `<Svg>`'s user units, in drawing order. */
  points: readonly DrawPoint[];
  stroke: string;
  strokeWidth?: number;
  /** A dashed line cannot draw itself with a dash offset, so it fades in instead. */
  strokeDasharray?: string;
  opacity?: number;
  /** ms before it starts. */
  delay?: number;
  duration?: number;
};

const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);
const EASING = Easing.bezier(...EASE_OUT);

/**
 * A chart line that draws itself from the first point to the last on mount (WRK-25 FR-6). Render it
 * inside a react-native-svg `<Svg>`. Later data changes show the new line at once. Reduce Motion aware.
 */
export function DrawLine({ points, stroke, strokeWidth = 2, strokeDasharray, opacity = 1, delay = 0, duration = DRAW_DURATION_MS }: DrawLineProps) {
  const reduced = useReducedMotion();
  // 0 = not drawn yet, 1 = fully drawn. SVG props cannot use the native driver.
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const draw = Animated.timing(progress, { toValue: 1, duration, delay, easing: EASING, useNativeDriver: false });
    draw.start();
    return () => draw.stop();
  }, [delay, duration, progress, reduced]);

  const common = {
    points: polylinePoints(points),
    fill: 'none',
    stroke,
    strokeWidth,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  };
  if (strokeDasharray) {
    return (
      <AnimatedPolyline
        {...common}
        strokeDasharray={strokeDasharray}
        opacity={progress.interpolate({ inputRange: [0, 1], outputRange: [0, opacity] })}
      />
    );
  }
  const { dash, gap, hidden } = drawDash(points, strokeWidth);
  return (
    <AnimatedPolyline
      {...common}
      opacity={opacity}
      strokeDasharray={[dash, gap]}
      strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [hidden, 0] })}
    />
  );
}

