/**
 * Web build of `ProgressRing` – Metro picks this file for web, native keeps ProgressRing.tsx.
 * Same props and look; the arc animates `stroke-dashoffset` with a CSS transition instead of
 * Reanimated, which keeps Reanimated (~430 KB) out of the web startup JS. It fills from 0 on mount
 * like native, and jumps straight to the value under `prefers-reduced-motion` (native: Reduce Motion).
 */
import { useEffect, useState, type ComponentType, type CSSProperties } from 'react';
import { View } from 'react-native';
import Svg, { Circle, type CircleProps } from 'react-native-svg';

import type { ProgressRingProps } from './ProgressRing';
import { motion } from './theme';
import { useTheme } from './useTheme';

export type { ProgressRingProps };

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** On web react-native-svg passes `style` to the DOM node (untyped there), so CSS transitions apply. */
const StyledCircle = Circle as unknown as ComponentType<CircleProps & { style?: CSSProperties }>;

/** Native: `withTiming(…, { duration: motion.duration * 2 })`, whose default easing is in-out quad. */
const ARC_TRANSITION: CSSProperties = {
  transitionProperty: 'stroke-dashoffset',
  transitionDuration: `${motion.duration * 2}ms`,
  transitionTimingFunction: 'cubic-bezier(0.455, 0.03, 0.515, 0.955)',
};

/** Circular progress (kcal left, daily score). Animates with a short CSS transition (Reduce Motion aware). */
export function ProgressRing({
  progress,
  size = 112,
  strokeWidth = 10,
  color,
  trackColor,
  children,
  accessibilityLabel,
  style,
}: ProgressRingProps) {
  const { colors } = useTheme();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const animate = useAnimateIn();
  const value = clamp01(progress);
  const shown = animate === 'pending' ? 0 : value;

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      // react-native-web ignores `accessibilityValue`; it maps the aria-* props.
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor ?? colors.surfaceNested}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <StyledCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color ?? colors.tint}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - shown)}
          style={animate === 'on' ? ARC_TRANSITION : undefined}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            inset: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

/**
 * 'pending' for the first two frames (the arc renders empty), then 'on' (arc moves to the value
 * with a transition). Two frames, so the browser has styled the empty arc before it changes.
 * Reduced motion: 'off' from the start – no mount fill, no transition.
 */
function useAnimateIn(): 'pending' | 'on' | 'off' {
  const [state, setState] = useState<'pending' | 'on' | 'off'>(() => (prefersReducedMotion() ? 'off' : 'pending'));
  useEffect(() => {
    if (state !== 'pending') return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setState('on'));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [state]);
  return state;
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
