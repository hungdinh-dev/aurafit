/**
 * Admin theme editor (AdminTheme.dc.html · A24): pure helpers around `themeConfigSchema`
 * (features/appConfig/theme.ts). No React, no I/O – unit tested.
 */
import {
  THEME_PRESETS,
  defaultThemeConfig,
  themeConfigSchema,
  type ThemeConfig,
  type ThemePresetKey,
} from '@/features/appConfig/theme';

export const HEX_RE = /^#[0-9A-F]{6}$/i;

export type ThemeChoice = ThemePresetKey | 'custom';

/** "4be3a7" / " #4be3a7 " → "#4BE3A7" (anything else is returned trimmed, still invalid). */
export function normalizeHex(input: string): string {
  const v = input.trim();
  const withHash = /^[0-9A-F]{6}$/i.test(v) ? `#${v}` : v;
  return HEX_RE.test(withHash) ? withHash.toUpperCase() : v;
}

export const isHex = (value: string) => HEX_RE.test(value.trim());

export function presetByKey(key: string) {
  return THEME_PRESETS.find((p) => p.key === key) ?? null;
}

/** The preset whose two colors match, else `custom` (the stored `preset` may be stale). */
export function choiceOf(config: Pick<ThemeConfig, 'dark' | 'light'>): ThemeChoice {
  const p = THEME_PRESETS.find(
    (x) => x.dark.toUpperCase() === config.dark.tint.toUpperCase() && x.light.toUpperCase() === config.light.tint.toUpperCase()
  );
  return p ? p.key : 'custom';
}

export function presetConfig(key: ThemePresetKey): ThemeConfig {
  const p = presetByKey(key) ?? THEME_PRESETS[0];
  return { schema: 1, preset: p.key, dark: { tint: p.dark }, light: { tint: p.light } };
}

/** Same accent (colors compared case-insensitively; the preset name does not change the app). */
export function sameTheme(a: ThemeConfig | null | undefined, b: ThemeConfig | null | undefined): boolean {
  const x = a ?? defaultThemeConfig();
  const y = b ?? defaultThemeConfig();
  return (
    x.dark.tint.toUpperCase() === y.dark.tint.toUpperCase() && x.light.tint.toUpperCase() === y.light.tint.toUpperCase()
  );
}

/** Editor input: the two hex fields as typed. */
export type ThemeDraft = { dark: string; light: string };

export function draftOf(config: ThemeConfig): ThemeDraft {
  return { dark: config.dark.tint.toUpperCase(), light: config.light.tint.toUpperCase() };
}

/** A valid config from the fields, or null while a field is not `#RRGGBB`. */
export function configFromDraft(draft: ThemeDraft): ThemeConfig | null {
  const dark = normalizeHex(draft.dark);
  const light = normalizeHex(draft.light);
  if (!isHex(dark) || !isHex(light)) return null;
  const preset = choiceOf({ dark: { tint: dark }, light: { tint: light } });
  const parsed = themeConfigSchema.safeParse({ schema: 1, preset, dark: { tint: dark }, light: { tint: light } });
  return parsed.success ? parsed.data : null;
}

/**
 * "4,8 : 1" (vi) / "4.8 : 1" (en). Rounded DOWN to one decimal so a failing 4.46 never reads
 * "4,5 : 1".
 */
export function formatRatio(ratio: number, language: 'vi' | 'en'): string {
  const value = Math.floor(ratio * 10) / 10;
  const text = new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
  return `${text} : 1`;
}
