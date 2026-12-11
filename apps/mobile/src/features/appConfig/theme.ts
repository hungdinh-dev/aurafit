import { z } from 'zod';

import { colors as baseColors, contrastRatio, readableTextOn, type ThemeColors } from '@/ui/theme';

/**
 * App accent published from AdminTheme.dc.html (A24) through `get_client_config()`.
 * Only the brand accent changes: nutrition, warning and recovery-map colors stay fixed so
 * charts keep their meaning between versions. Applied at the next app start (cached in kv).
 */

export const THEME_PRESETS = [
  { key: 'aurafit', name: { vi: 'AuraFit xanh (mặc định)', en: 'AuraFit mint (default)' }, dark: '#4BE3A7', light: '#0B7A53' },
  { key: 'orange', name: { vi: 'Cam năng lượng', en: 'Energy orange' }, dark: '#FF9F45', light: '#B4530A' },
  { key: 'violet', name: { vi: 'Tím bình tĩnh', en: 'Calm violet' }, dark: '#A79FFF', light: '#5E52E0' },
  { key: 'blue', name: { vi: 'Xanh trời', en: 'Sky blue' }, dark: '#5AB0FF', light: '#0062CC' },
  { key: 'lime', name: { vi: 'Vàng chanh', en: 'Lime' }, dark: '#D4E157', light: '#9EA700' },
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
export function isDefaultTheme(c: ThemeConfig): boolean {
  return (
    c.dark.tint.toUpperCase() === baseColors.dark.tint.toUpperCase() &&
    c.light.tint.toUpperCase() === baseColors.light.tint.toUpperCase()
  );
}

function soft(color: string, alpha: number): string {
  const n = (i: number) => parseInt(color.slice(i, i + 2), 16);
  return `rgba(${n(1)},${n(3)},${n(5)},${alpha})`;
}

export type AccentTokens = Pick<ThemeColors, 'tint' | 'onTint' | 'tintText' | 'tintSoft'>;

/** Accent tokens of one scheme for a published config (`null` config → built-in tokens). */
export function accentTokens(config: ThemeConfig | null, scheme: 'light' | 'dark'): AccentTokens {
  const base = baseColors[scheme];
  if (!config || isDefaultTheme(config)) {
    return { tint: base.tint, onTint: base.onTint, tintText: base.tintText, tintSoft: base.tintSoft };
  }
  const tint = config[scheme].tint.toUpperCase();
  return {
    tint,
    onTint: readableTextOn(tint),
    tintText: tint,
    tintSoft: soft(tint, scheme === 'dark' ? 0.16 : 0.1),
  };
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
