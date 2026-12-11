import { create } from 'zustand';

import { kv } from '@/lib/storage';

import { applyThemePreference } from './platform';

/**
 * Appearance preferences (screen 40 · PWA-05): theme, text size, Reduce Transparency, Increase
 * Contrast. Device-level (no database column), persisted with `kv` and read synchronously at
 * startup, so the first frame already has the right theme.
 *
 * Web: `kv` is localStorage, and the inline script in public/index.html reads
 * `localStorage[APPEARANCE_STORAGE_KEY]` → JSON `.theme` before the bundle loads (no flash of the
 * wrong theme). Keep the key and the `theme` field in sync with that script.
 */
export type ThemePreference = 'system' | 'light' | 'dark';
export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Five text sizes of the Appearance mockup (body 15 · 16 · 17 · 19 · 21 pt). */
export type TextSize = 'xs' | 's' | 'm' | 'l' | 'xl';
export const TEXT_SIZES: readonly TextSize[] = ['xs', 's', 'm', 'l', 'xl'];
export const BODY_SIZE = 17;
export const TEXT_SIZE_BODY: Readonly<Record<TextSize, number>> = { xs: 15, s: 16, m: 17, l: 19, xl: 21 };

export type AppearancePrefs = {
  theme: ThemePreference;
  /** Used only when `followSystemTextSize` is off. */
  textSize: TextSize;
  /** Follow the device text size (iOS Dynamic Type; iPhone Safari's text size on web). */
  followSystemTextSize: boolean;
  /** Glass → solid. Effective = this OR the OS setting. */
  reduceTransparency: boolean;
  /** Stronger secondary text, separators and glass edges. Effective = this OR the OS setting. */
  increaseContrast: boolean;
  /** Short sound effects (set done, rest over, workout finished…). They mix with the user's music. */
  soundEffects: boolean;
};

export const DEFAULT_APPEARANCE: AppearancePrefs = {
  theme: 'system',
  textSize: 'm',
  followSystemTextSize: true,
  reduceTransparency: false,
  increaseContrast: false,
  soundEffects: true,
};

export const APPEARANCE_STORAGE_KEY = 'aurafit.appearance';

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

/** Stored JSON → prefs. Unknown / invalid fields fall back to the defaults. */
export function parseAppearance(raw: string | null): AppearancePrefs {
  if (!raw) return DEFAULT_APPEARANCE;
  try {
    const p = JSON.parse(raw) as Partial<Record<keyof AppearancePrefs, unknown>> | null;
    if (!p || typeof p !== 'object') return DEFAULT_APPEARANCE;
    const bool = (k: 'followSystemTextSize' | 'reduceTransparency' | 'increaseContrast' | 'soundEffects') =>
      typeof p[k] === 'boolean' ? p[k] : DEFAULT_APPEARANCE[k];
    return {
      theme: isOneOf(THEME_PREFERENCES, p.theme) ? p.theme : DEFAULT_APPEARANCE.theme,
      textSize: isOneOf(TEXT_SIZES, p.textSize) ? p.textSize : DEFAULT_APPEARANCE.textSize,
      followSystemTextSize: bool('followSystemTextSize'),
      reduceTransparency: bool('reduceTransparency'),
      increaseContrast: bool('increaseContrast'),
      soundEffects: bool('soundEffects'),
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

type AppearanceStore = AppearancePrefs & {
  set: <K extends keyof AppearancePrefs>(key: K, value: AppearancePrefs[K]) => void;
};

const initial = parseAppearance(kv.getString(APPEARANCE_STORAGE_KEY));
// Native: force the UIKit interface style before the first frame (native tab bar, sheets, alerts).
applyThemePreference(initial.theme);

export const useAppearance = create<AppearanceStore>((set, get) => ({
  ...initial,
  set: (key, value) => {
    if (get()[key] === value) return;
    set({ [key]: value } as Pick<AppearancePrefs, typeof key>);
    const { set: _omit, ...prefs } = get();
    kv.setString(APPEARANCE_STORAGE_KEY, JSON.stringify(prefs));
    if (key === 'theme') applyThemePreference(prefs.theme);
  },
}));

/** Multiplier of the 17-pt body for a manual text size. */
export function textSizeScale(size: TextSize): number {
  return TEXT_SIZE_BODY[size] / BODY_SIZE;
}
