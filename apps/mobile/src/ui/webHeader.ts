import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './useTheme';

/** Height of the web navigation bar below the status bar: the iPhone bar (44 pt), not Android's 64. */
export const WEB_HEADER_BAR = 44;

/**
 * Web options for the back-button bar of pushed screens (`PushedHeader`, `BackHeader`). The web has no
 * blurred native bar, so the bar is opaque and the content starts below it (`Screen` then skips the
 * top inset). Its height is the top inset + 44 pt; the default web bar is 64 pt tall, which left a
 * large empty band above every pushed screen's title. Native returns null (keeps the iOS bar).
 */
export function useWebHeaderOptions() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'web') return null;
  // The typed `headerStyle` only lists `backgroundColor`; the web (JS) header also reads `height` –
  // the whole bar, status bar included.
  const headerStyle = { backgroundColor: colors.background, height: insets.top + WEB_HEADER_BAR };
  return { headerTransparent: false, headerStyle };
}
