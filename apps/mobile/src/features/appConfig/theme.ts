import { z } from 'zod';

import { colors as baseColors, contrastRatio, readableTextOn, type ThemeColors } from '@/ui/theme';

import { TINT_SOFT_ALPHA, deriveAccent, withAlpha } from './color';

/**
 * App accent. The default for everyone is published from AdminThemeDefault.dc.html (A24b) through
 * `get_client_config()`; each account can pick its own (Settings → Appearance, UI-05), which wins.
 * Only the brand accent changes: nutrition, warning and recovery-map colors stay fixed so
 * charts keep their meaning.
 *
 * `lightText` = the accent as text on the light theme (also on nested cards and soft chips).
 * Every palette passes the checks of appConfig.test.ts; keys are stored in `profiles.accent`.
 */

export const THEME_PRESETS = [
  { key: 'aurafit', name: { vi: 'Xanh AuraFit', en: 'AuraFit mint' }, dark: '#4BE3A7', light: '#0B7A53', lightText: '#096B49' },
  { key: 'orange', name: { vi: 'Cam', en: 'Orange' }, dark: '#FF9F45', light: '#B0500A', lightText: '#994608' },
  { key: 'violet', name: { vi: 'Tím', en: 'Violet' }, dark: '#A79FFF', light: '#5E52E0', lightText: '#5146CC' },
  { key: 'blue', name: { vi: 'Xanh trời', en: 'Sky blue' }, dark: '#5AB0FF', light: '#0062CC', lightText: '#0056B3' },
  { key: 'lime', name: { vi: 'Vàng chanh', en: 'Lime' }, dark: '#D4E157', light: '#66700A', lightText: '#586108' },
  { key: 'pink', name: { vi: 'Hồng', en: 'Pink' }, dark: '#FF8FB8', light: '#C2255C', lightText: '#A81E4E' },
  { key: 'teal', name: { vi: 'Xanh ngọc', en: 'Teal' }, dark: '#4FD1E0', light: '#08758C', lightText: '#06667A' },
  { key: 'graphite', name: { vi: 'Than chì', en: 'Graphite' }, dark: '#D1D1D6', light: '#48484A', lightText: '#3A3A3C' },
] as const;
export type ThemePresetKey = (typeof THEME_PRESETS)[number]['key'];

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const themeConfigSchema = z.object({
  schema: z.literal(1),
  /** A preset key, or `custom` for hand-picked colors. */
  preset: z.string().max(40),
  dark: z.object({ tint: hex }),
  light: z.object({ tint: hex }),
});
export type ThemeConfig = z.infer<typeof themeConfigSchema>;

export function defaultThemeConfig(): ThemeConfig {
  return { schema: 1, preset: 'aurafit', dark: { tint: baseColors.dark.tint }, light: { tint: baseColors.light.tint } };
}

/** True when the config is exactly the built-in accent (nothing to override). */
export function isDefaultTheme(c: AccentSource): boolean {
  return (
    c.dark.tint.toUpperCase() === baseColors.dark.tint.toUpperCase() &&
    c.light.tint.toUpperCase() === baseColors.light.tint.toUpperCase()
  );
}

/** What the accent tokens are built from: a published config, or an account's own choice. */
export type AccentSource = { dark: { tint: string }; light: { tint: string; text?: string } };

/** The preset with exactly these two colors (the stored `preset` name may be stale). */
export function matchPreset(c: AccentSource) {
  return (
    THEME_PRESETS.find((p) => p.dark === c.dark.tint.toUpperCase() && p.light === c.light.tint.toUpperCase()) ?? null
  );
}

export type AccentTokens = Pick<ThemeColors, 'tint' | 'onTint' | 'tintText' | 'tintSoft'>;

/** Accent tokens of one scheme (`null` → built-in tokens). */
export function accentTokens(config: AccentSource | null, scheme: 'light' | 'dark'): AccentTokens {
  const base = baseColors[scheme];
  if (!config || isDefaultTheme(config)) {
    return { tint: base.tint, onTint: base.onTint, tintText: base.tintText, tintSoft: base.tintSoft };
  }
  const tint = config[scheme].tint.toUpperCase();
  // Presets and derived colors have a separate text shade and are checked with the app's own
  // button text. An admin's hand-picked pair is used as typed; its checks gate publishing.
  const lightText = matchPreset(config)?.lightText ?? config.light.text;
  return {
    tint,
    onTint: lightText ? base.onTint : readableTextOn(tint),
    tintText: scheme === 'light' && lightText ? lightText : tint,
    tintSoft: withAlpha(tint, TINT_SOFT_ALPHA[scheme]),
  };
}

// --- An account's own accent (`profiles.accent`, UI-05) ----------------------------------------

/** A preset key or `#RRGGBB`; null = follow the app default. */
export type AccentChoice = string | null;

export const isHexChoice = (choice: AccentChoice): choice is string => !!choice && /^#[0-9A-F]{6}$/.test(choice);

/** Stored value → a choice this app version can draw (an unknown key follows the default). */
export function parseAccentChoice(raw: unknown): AccentChoice {
  if (typeof raw !== 'string') return null;
  return isHexChoice(raw) || THEME_PRESETS.some((p) => p.key === raw) ? raw : null;
}

/** Colors of a choice; null for "follow the default". */
export function accentSourceOf(choice: AccentChoice): AccentSource | null {
  if (!choice) return null;
  if (isHexChoice(choice)) {
    const d = deriveAccent(choice);
    return { dark: { tint: d.dark }, light: { tint: d.light, text: d.lightText } };
  }
  const p = THEME_PRESETS.find((x) => x.key === choice);
  return p ? { dark: { tint: p.dark }, light: { tint: p.light, text: p.lightText } } : null;
}

/** The palette on screen for a choice: its own, or the published default's. Null for a hand-picked colour. */
export function presetOnScreen(choice: AccentChoice, published: AccentSource | null) {
  if (choice) return THEME_PRESETS.find((p) => p.key === choice) ?? null;
  return published ? matchPreset(published) : THEME_PRESETS[0];
}

export type ContrastCheck = {
  id: 'darkText' | 'darkOnButton' | 'lightText' | 'lightOnButton';
  scheme: 'light' | 'dark';
  foreground: string;
  background: string;
  ratio: number;
  pass: boolean;
};

/** WCAG AA for text (4.5:1) – the four checks of A24, against the real app background and cards. */
export const MIN_TEXT_CONTRAST = 4.5;

export function contrastChecks(config: ThemeConfig): ContrastCheck[] {
  const out: ContrastCheck[] = [];
  for (const scheme of ['dark', 'light'] as const) {
    const t = accentTokens(config, scheme);
    const base = baseColors[scheme];
    // Accent as text: worst of page background and card surface.
    const onBg = contrastRatio(t.tintText, base.background);
    const onSurface = contrastRatio(t.tintText, base.surface);
    const textBg = onBg <= onSurface ? base.background : base.surface;
    const textRatio = Math.min(onBg, onSurface);
    out.push({
      id: scheme === 'dark' ? 'darkText' : 'lightText',
      scheme,
      foreground: t.tintText,
      background: textBg,
      ratio: textRatio,
      pass: textRatio >= MIN_TEXT_CONTRAST,
    });
    const btn = contrastRatio(t.onTint, t.tint);
    out.push({
      id: scheme === 'dark' ? 'darkOnButton' : 'lightOnButton',
      scheme,
      foreground: t.onTint,
      background: t.tint,
      ratio: btn,
      pass: btn >= MIN_TEXT_CONTRAST,
    });
  }
  return out;
}

export function themePasses(config: ThemeConfig): boolean {
  return contrastChecks(config).every((c) => c.pass);
}
