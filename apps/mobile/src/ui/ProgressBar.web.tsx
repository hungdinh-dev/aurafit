/**
 * Web build of `ProgressBar` – Metro picks this file for web, native keeps ProgressBar.tsx.
 * Same props and look; the fill width animates with a CSS transition instead of Reanimated, which
 * keeps Reanimated (~430 KB) out of the web startup JS. It fills from 0 on mount like native, and
 * jumps straight to the value under `prefers-reduced-motion` (native: Reduce Motion).
 */
import { useEffect, useState } from 'react';
import { View, type ViewStyle } from 'react-native';

import type { ProgressBarProps } from './ProgressBar';
import { motion } from './theme';
import { useTheme } from './useTheme';

export type { ProgressBarProps };

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Native: `withTiming(…, { duration: motion.duration * 2 })`, whose default easing is in-out quad. */
const FILL_TRANSITION = {
  transitionProperty: 'width',
  transitionDuration: `${motion.duration * 2}ms`,
  transitionTimingFunction: 'cubic-bezier(0.455, 0.03, 0.515, 0.955)',
} as unknown as ViewStyle;

/** Thin horizontal progress bar (macros, daily score, water). */
export function ProgressBar({ progress, color, trackColor, height = 4, accessibilityLabel, style }: ProgressBarProps) {
  const { colors } = useTheme();
  const animate = useAnimateIn();
  const value = clamp01(progress);
  const shown = animate === 'pending' ? 0 : value;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      // react-native-web ignores `accessibilityValue`; it maps the aria-* props.
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      style={[
        {
          height,
          borderRadius: height / 2,
          backgroundColor: trackColor ?? colors.surfaceNested,
          overflow: 'hidden',
        },
        style,
      ]}>
      <View
        style={[
          { height: '100%', width: `${shown * 100}%`, borderRadius: height / 2, backgroundColor: color ?? colors.tint },
          animate === 'on' ? FILL_TRANSITION : null,
        ]}
      />
    </View>
  );
}

/**
 * 'pending' for the first two frames (the fill renders empty), then 'on' (fill moves to the value
 * with a transition). Two frames, so the browser has styled the empty fill before it changes.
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
