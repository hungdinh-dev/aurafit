import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Web: read synchronously, so the first frame already knows (no animation flash). */
export function prefersReducedMotionNow(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * iOS Reduce Motion / `prefers-reduced-motion`. Loading pulses and fade-ins stand still when it is on.
 * Native reads it asynchronously, so the first frame may still animate.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotionNow);
  useEffect(() => {
    let alive = true;
    let remove: (() => void) | undefined;
    try {
      AccessibilityInfo.isReduceMotionEnabled()
        .then((value) => alive && setReduced(!!value))
        .catch(() => undefined);
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (value: boolean) => setReduced(!!value));
      remove = () => sub.remove();
    } catch {
      // AccessibilityInfo unavailable (tests)
    }
    return () => {
      alive = false;
      remove?.();
    };
  }, []);
  return reduced;
}
