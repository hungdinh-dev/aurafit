import { useSyncExternalStore } from 'react';
import { Appearance, Dimensions, Platform } from 'react-native';

import { textSizeScale, useAppearance, type ThemePreference } from '@/features/appearance/store';
import { getSystemAccessibility, subscribeSystemAccessibility } from '@/features/appearance/systemAccessibility';

import { getAccentOverride, subscribeAccentOverride } from './accent';
import {
  radii,
  scaleTypography,
  spacing,
  themeColors,
  typography,
  type ColorSchemeName,
  type ThemeColors,
} from './theme';

export type Theme = {
  scheme: ColorSchemeName;
  isDark: boolean;
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  /** Text styles at the user's text size (Appearance). */
  typography: typeof typography;
  /** The user's choice: follow the system, or always light / dark. */
  preference: ThemePreference;
  /** Effective Increase Contrast (Appearance switch OR OS setting) – `colors` already apply it. */
  increaseContrast: boolean;
  /** Effective Reduce Transparency (Appearance switch OR OS setting) – glass becomes solid. */
  reduceTransparency: boolean;
  /** Body text size ÷ 17 pt as the user sees it (OS scale included). */
  textScale: number;
};

const IS_WEB = Platform.OS === 'web';

// One shared snapshot for every component: inputs = system scheme, Appearance prefs, OS display
// settings and (native) the OS font scale. Recomputed only when one of them changes.
let cached: { key: string; theme: Theme } | null = null;

function snapshot(): Theme {
  const system: ColorSchemeName = Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  const prefs = useAppearance.getState();
  const os = getSystemAccessibility();
  const fontScale = IS_WEB ? 1 : Dimensions.get('window').fontScale || 1;
  const accent = getAccentOverride();
  const key = [
    system,
    prefs.theme,
    prefs.textSize,
    prefs.followSystemTextSize,
    prefs.reduceTransparency,
    prefs.increaseContrast,
    os.reduceTransparency,
    os.increaseContrast,
    os.textScale,
    fontScale,
    accent.version,
  ].join('|');
  if (cached?.key === key) return cached.theme;

  const scheme = prefs.theme === 'system' ? system : prefs.theme;
  const increaseContrast = prefs.increaseContrast || os.increaseContrast;
  const reduceTransparency = prefs.reduceTransparency || os.reduceTransparency;
  // Native "follow system": React Native applies Dynamic Type itself. Manual size: cancel the OS
  // scale so the chosen size is exact. Web: no OS scaling, apply the size here.
  const wanted = prefs.followSystemTextSize ? (IS_WEB ? os.textScale : fontScale) : textSizeScale(prefs.textSize);
  const theme: Theme = {
    scheme,
    isDark: scheme === 'dark',
    // Admin-published accent (features/appConfig) over the built-in tokens.
    colors: accent.value
      ? { ...themeColors(scheme, increaseContrast), ...accent.value[scheme] }
      : themeColors(scheme, increaseContrast),
    spacing,
    radii,
    typography: prefs.followSystemTextSize && !IS_WEB ? typography : scaleTypography(wanted, fontScale),
    preference: prefs.theme,
    increaseContrast,
    reduceTransparency,
    textScale: wanted,
  };
  cached = { key, theme };
  return theme;
}

const listeners = new Set<() => void>();
let attached = false;

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  if (!attached) {
    attached = true;
    // App-lifetime sources, attached once for all components.
    Appearance.addChangeListener(emit);
    useAppearance.subscribe(emit);
    subscribeSystemAccessibility(emit);
    subscribeAccentOverride(emit);
    if (!IS_WEB) Dimensions.addEventListener('change', emit);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Current theme: the user's Appearance choices (Settings → Appearance) on top of the system
 * light/dark setting, Increase Contrast, Reduce Transparency and text size.
 */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Semantic text colors accepted by `<Text color>` / `<SymbolIcon color>`. */
export type SemanticColor =
  | 'label'
  | 'secondary'
  | 'tertiary'
  | 'tint'
  | 'onTint'
  | 'destructive'
  | 'warning'
  | 'success';

export function resolveColor(c: ThemeColors, color: SemanticColor | (string & {})): string {
  switch (color) {
    case 'label':
      return c.label;
    case 'secondary':
      return c.secondaryLabel;
    case 'tertiary':
      return c.tertiaryLabel;
    case 'tint':
      // Accent as text/icon: the ≥ 4.5:1 variant (`--accent-text`); `colors.tint` is the fill.
      return c.tintText;
    case 'onTint':
      return c.onTint;
    case 'destructive':
      return c.destructive;
    case 'warning':
      return c.warning;
    case 'success':
      return c.success;
    default:
      return color;
  }
}
