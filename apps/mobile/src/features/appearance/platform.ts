import { Appearance } from 'react-native';

import type { ThemePreference } from './store';

/**
 * Native: override the app's interface style so UIKit parts we don't draw (native tab bar,
 * Liquid Glass, sheets, alerts, keyboard, date pickers) follow the user's choice.
 * `useColorScheme()` then reports the forced scheme too. 'system' removes the override.
 */
export function applyThemePreference(preference: ThemePreference): void {
  try {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  } catch {
    // Appearance module unavailable (tests, out-of-tree platforms)
  }
}
