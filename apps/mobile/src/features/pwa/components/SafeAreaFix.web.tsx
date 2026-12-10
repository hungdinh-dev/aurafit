import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { isIosWeb, isStandaloneWebApp } from '@/features/auth/platform';

import { fixedTopInset } from '../safeArea';

/**
 * Re-provides the safe-area insets with a top fallback for the iOS Home Screen app, where iOS 26
 * can report `env(safe-area-inset-top)` = 0 (see safeArea.ts). Everything below reads the fixed
 * value through `useSafeAreaInsets()` (Screen, sheets, dialogs, banners).
 */
export function SafeAreaFix({ children }: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const top = useMemo(() => {
    if (!isIosWeb()) return insets.top;
    const ua = navigator.userAgent ?? '';
    const iPhone = /iPhone|iPod/.test(ua);
    return fixedTopInset(insets.top, {
      standalone: isStandaloneWebApp(),
      iPhone,
      iPad: !iPhone,
      portrait: height >= width,
      screenLongSide: Math.max(window.screen?.width ?? 0, window.screen?.height ?? 0),
    });
  }, [insets.top, width, height]);

  const value = useMemo(() => (top === insets.top ? insets : { ...insets, top }), [insets, top]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
