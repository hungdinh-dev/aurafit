/**
 * Design tokens – docs/03-design/design-language.md §3 (final light/dark tokens, 12/2026).
 * iOS-like semantic colors (light/dark) + ONE brand accent (mint). Data colors only in charts/bars.
 * Use through `useTheme()` (it applies the user's Appearance choices); never hard-code hex values
 * in screens.
 *
 * Contrast (WCAG 2.x; `src/features/appearance/__tests__/contrast.test.ts` keeps these honest):
 * text tokens ≥ 4.5:1 on `background` and `surface` in both themes, ≥ 3:1 for icons/controls.
 * - `tertiaryLabel`, `tint` (as text) and `destructive` are NOT for text on `surfaceNested` in
 *   light mode (4.0 · 4.3 · 4.3) – the design doc's "không dùng trên bề mặt lồng" rule.
 * - `tint` is the FILL accent (buttons, rings, switches); text/links use `tintText`
 *   (`<Text color="tint">` already resolves to it).
 */
import { Platform, type TextStyle } from 'react-native';

export type ColorSchemeName = 'light' | 'dark';

const dark = {
  /** `--bg` systemBackground / grouped background */
  background: '#000000',
  /** `--surface` secondarySystemGroupedBackground – cards, grouped lists */
  surface: '#1C1C1E',
  /** tertiary – nested elements, tracks, inputs inside cards */
  surfaceNested: '#2C2C2E',
  /** `--label` */
  label: '#FFFFFF',
  /** `--label-2` secondary text: 8.2 on bg · 6.6 on surface · 5.4 on nested */
  secondaryLabel: '#A1A1A8',
  /** `--label-3` captions, timestamps, chevrons: 6.4 on bg · 5.2 on surface (4.3 on nested – avoid) */
  tertiaryLabel: '#8E8E93',
  /** `--sep` decorative hairlines */
  separator: '#38383A',
  /** Borders that must be seen (≥ 3:1): unchecked checkboxes, input outlines, sleeves. */
  separatorStrong: '#8E8E93',
  /** systemFill – segmented control track, switch off track, plain chips */
  fill: 'rgba(120,120,128,0.32)',
  fillSelected: '#636366',
  /** `--accent` brand mint (fill): primary actions + the user's own progress only */
  tint: '#4BE3A7',
  /** Text/icon on top of a filled tint button (`--on-accent`, 11.6:1) */
  onTint: '#00140C',
  /** `--accent-text` accent as text/link/icon (≥ 4.5:1), e.g. the selected web tab */
  tintText: '#4BE3A7',
  tintSoft: 'rgba(75,227,167,0.16)',
  /** `--danger` (text + icons): 7.5 on bg · 6.0 on surface · 5.0 on `destructiveSoft` */
  destructive: '#FF6961',
  /** `--danger-soft` background of destructive tinted buttons and error notices */
  destructiveSoft: 'rgba(255,69,58,0.16)',
  /** `--warning` */
  warning: '#FFB340',
  warningSoft: 'rgba(255,179,64,0.14)',
  /** `--success` – also the "on" track of switches */
  success: '#30D158',
  streak: '#FF9F0A',
  shield: '#64D2FF',
  /**
   * Translucent glass fill (`--glass-bg`) where Liquid Glass / expo-blur are unavailable: web
   * (under a CSS backdrop blur) and Android. White text on it ≥ 6.7:1 even over a white photo.
   */
  glassFallback: 'rgba(28,28,30,0.72)',
  /** Opaque glass (`--glass-solid`) for Reduce Transparency / Increase Contrast */
  glassSolid: '#2C2C2E',
  glassBorder: 'rgba(255,255,255,0.22)',
  /** Chart / bar colors (`--protein` …). As text on `surface`: ≥ 5.6:1. */
  data: {
    protein: '#8F84FF',
    carb: '#5AB0FF',
    fat: '#FFB36B',
    sugar: '#F58FB4',
    water: '#40C8E0',
    sleep: '#A79FFF',
    fiber: '#7BD88F',
  },
  /** Aura tier colors (character aura, Profile): ring, bars and the score in `metric` type. */
  aura: {
    gray: '#8E8E93',
    green: '#4BE3A7',
    blue: '#5AB0FF',
    purple: '#8F84FF',
    gold: '#FFD27A',
    red: '#FF7A59',
  },
  /**
   * Recovery map scale (mockup 9c, `--rec-1…4`): fatigue gets lighter and pinker step by step.
   * `body` = the figure's non-muscle outline (head, hands, knees, feet). Always paired with a
   * text label (legend, chip) – never the only carrier of the level.
   */
  recovery: {
    heavy: '#FF6A8A',
    moderate: '#D0577F',
    light: '#A0678F',
    ready: '#6E6B7C',
    body: '#4A4855',
  },
  /**
   * Former tile colors behind ListRow icons (iOS Settings style; white glyph ≥ 3:1 on each). Since
   * UI-01 "Icon sạch" no icon sits on a tile: list icons use `label`, and colour only means
   * something – `destructive`, `warning`, `streak`, `shield`, `tintText` (`ListRow iconTone`). Kept
   * for the call sites that still pass `iconColor` (ignored); don't use for new icons.
   */
  icon: {
    blue: '#0A84FF',
    indigo: '#5E5CE6',
    green: '#248A3D',
    orange: '#C25E00',
    red: '#FF453A',
    pink: '#FF375F',
    teal: '#0A7D8C',
    gray: '#8E8E93',
    mint: '#0B7A53',
  },
} as const;

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type ThemeColors = Widen<typeof dark>;

const light: ThemeColors = {
  background: '#F2F2F7',
  surface: '#FFFFFF',
  /** Kept at #E5E5EA (`--surface-3`): nested cards also sit directly on `background`. */
  surfaceNested: '#E5E5EA',
  label: '#000000',
  /** 5.4 on bg · 6.0 on surface · 4.8 on nested */
  secondaryLabel: '#636366',
  /** 4.5 on bg · 5.1 on surface (4.0 on nested – avoid) */
  tertiaryLabel: '#6E6E73',
  separator: '#D1D1D6',
  separatorStrong: '#8E8E93',
  fill: 'rgba(120,120,128,0.16)',
  fillSelected: '#FFFFFF',
  /** White text on it 5.35:1; as text 4.8 on bg · 5.35 on surface */
  tint: '#0B7A53',
  onTint: '#FFFFFF',
  /** 5.9 on bg · 6.5 on surface · 5.2 on nested */
  tintText: '#096B49',
  tintSoft: 'rgba(11,122,83,0.10)',
  /** 4.8 on bg · 5.4 on surface */
  destructive: '#D70015',
  destructiveSoft: 'rgba(215,0,21,0.08)',
  /** 4.7 on bg · 5.2 on surface */
  warning: '#B25000',
  warningSoft: 'rgba(178,80,0,0.08)',
  /** 4.6 on bg · 5.1 on surface */
  success: '#1B7F37',
  streak: '#B25000',
  shield: '#0071A4',
  glassFallback: 'rgba(250,250,252,0.72)',
  glassSolid: '#FFFFFF',
  glassBorder: 'rgba(0,0,0,0.08)',
  data: {
    protein: '#5E52E0',
    carb: '#1A6DBF',
    fat: '#A8590F',
    sugar: '#B83A72',
    water: '#08758C',
    sleep: '#6F63E0',
    fiber: '#2B7A3E',
  },
  aura: {
    gray: '#6E6E73',
    green: '#0B7A53',
    blue: '#1A6DBF',
    purple: '#5E52E0',
    gold: '#9A6700',
    red: '#C93A12',
  },
  recovery: {
    heavy: '#E8335F',
    moderate: '#D9507B',
    light: '#C27AA8',
    ready: '#A9A6B8',
    body: '#D6D3DE',
  },
  icon: {
    blue: '#007AFF',
    indigo: '#5856D6',
    green: '#248A3D',
    orange: '#C25E00',
    red: '#D70015',
    pink: '#FF2D55',
    teal: '#0A7D8C',
    gray: '#636366',
    mint: '#0B7A53',
  },
};

export const colors: Record<ColorSchemeName, ThemeColors> = { light, dark };

/**
 * Increase Contrast (Appearance switch, iOS "Increase Contrast", web `prefers-contrast: more`):
 * darker/lighter secondary text, visible separators and glass edges (Appearance mockup `.hc`).
 */
export const highContrastColors: Record<ColorSchemeName, ThemeColors> = {
  dark: {
    ...dark,
    secondaryLabel: '#C7C7CC',
    tertiaryLabel: '#98989F',
    separator: '#8E8E93',
    separatorStrong: '#AEAEB2',
    glassBorder: '#8E8E93',
  },
  light: {
    ...light,
    secondaryLabel: '#3C3C43',
    tertiaryLabel: '#636366',
    separator: '#8E8E93',
    separatorStrong: '#6E6E73',
    glassBorder: '#8E8E93',
  },
};

export function themeColors(scheme: ColorSchemeName, increaseContrast = false): ThemeColors {
  return (increaseContrast ? highContrastColors : colors)[scheme];
}

/** Brand accent of the mockups (dark theme). Prefer `useTheme().colors.tint`. */
export const BRAND_MINT = dark.tint;

// ---------------------------------------------------------------------------------------------
// Color math (WCAG 2.x) – for data colors whose text color must be picked at runtime.
// ---------------------------------------------------------------------------------------------

type RGBA = [number, number, number, number];

/** `#RGB`, `#RRGGBB`, `#RRGGBBAA`, `rgb()` / `rgba()`; null for anything else. */
export function parseColor(color: string): RGBA | null {
  const c = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((h) => h + h).join('') : hex;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1];
  }
  const fn = /^rgba?\(([^)]+)\)$/i.exec(c)?.[1];
  if (fn) {
    const p = fn.split(/[\s,/]+/).filter(Boolean).map(Number);
    if (p.length >= 3 && p.every(Number.isFinite)) return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
  }
  return null;
}

function toHex([r, g, b]: RGBA): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Opaque color of `top` painted over `bottom` (alpha compositing). Unparseable → `bottom`. */
export function composite(top: string, bottom: string): string {
  const t = parseColor(top);
  const b = parseColor(bottom);
  if (!b) return bottom;
  if (!t) return toHex(b);
  const a = t[3];
  return toHex([t[0] * a + b[0] * (1 - a), t[1] * a + b[1] * (1 - a), t[2] * a + b[2] * (1 - a), 1]);
}

function luminance(color: string): number {
  const c = parseColor(color) ?? [0, 0, 0, 1];
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
}

/**
 * WCAG contrast ratio of `foreground` on `background`. Translucent colors are composited first:
 * pass the backdrop as `base` when `background` itself is translucent.
 */
export function contrastRatio(foreground: string, background: string, base = '#000000'): number {
  const bg = composite(background, base);
  const fg = composite(foreground, bg);
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Black or white – whichever reads better on `background` (e.g. text on a heat-map tile). */
export function readableTextOn(background: string, base = '#000000'): '#000000' | '#FFFFFF' {
  return contrastRatio('#FFFFFF', background, base) >= contrastRatio('#000000', background, base)
    ? '#FFFFFF'
    : '#000000';
}

// ---------------------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------------------

/** 8-pt grid. Screen gutter = 16, gap between groups 24–32. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  /** Horizontal screen margin */
  gutter: 16,
  /** Vertical gap between groups/sections */
  section: 28,
} as const;

/** Concentric radii: group 26 → inner 16–18 → pill (fully rounded). */
export const radii = {
  group: 26,
  inner: 16,
  field: 14,
  tile: 8,
  pill: 999,
} as const;

/** Minimum touch target (HIG). */
export const MIN_TOUCH = 44;

/**
 * SF Pro Rounded for numbers: `ui-rounded` on iOS. On web the same CSS stack as the mockups – Safari
 * resolves `ui-rounded` to SF Pro Rounded, other browsers fall back to the system UI font.
 * Android keeps the system font.
 */
export const ROUNDED_FONT = Platform.select({
  ios: 'ui-rounded',
  web: 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  default: undefined,
});

export type TextVariant =
  | 'largeTitle'
  | 'title'
  | 'headline'
  | 'body'
  | 'subheadline'
  | 'footnote'
  | 'caption'
  | 'metric'
  | 'metricLarge';

/** Dynamic Type base sizes (iOS default "Large" content size). */
export const typography: Record<TextVariant, TextStyle> = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.26 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.43 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.43 },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.23 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  metric: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    fontFamily: ROUNDED_FONT,
    fontVariant: ['tabular-nums'],
  },
  metricLarge: {
    fontSize: 52,
    lineHeight: 56,
    fontWeight: '700',
    fontFamily: ROUNDED_FONT,
    fontVariant: ['tabular-nums'],
  },
};

/**
 * Largest text scale per variant – big titles and numbers stop growing so they don't overflow
 * (same values as `maxFontSizeMultiplier` in `Text`).
 */
export const MAX_FONT_SCALE: Partial<Record<TextVariant, number>> = {
  largeTitle: 1.5,
  metric: 1.4,
  metricLarge: 1.3,
};

const round = (v: number, step: number) => Math.round(v / step) * step;

/**
 * `typography` at a user text size. `scale` = wanted size ÷ base (1 = default, 21/17 = "x-large");
 * `platformScale` = the factor the platform will still apply on top (iOS Dynamic Type through
 * `allowFontScaling`; always 1 on web). The result cancels it, so the final size is
 * `min(scale, cap) × base` for every variant.
 */
export function scaleTypography(scale: number, platformScale = 1): Record<TextVariant, TextStyle> {
  if (scale === 1 && platformScale === 1) return typography;
  const out = {} as Record<TextVariant, TextStyle>;
  for (const variant of Object.keys(typography) as TextVariant[]) {
    const base = typography[variant];
    const cap = MAX_FONT_SCALE[variant] ?? Infinity;
    const m = Math.min(scale, cap) / Math.min(platformScale, cap);
    out[variant] =
      Math.abs(m - 1) < 0.001
        ? base
        : {
            ...base,
            fontSize: round((base.fontSize ?? 17) * m, 0.5),
            lineHeight: base.lineHeight != null ? Math.round(base.lineHeight * m) : undefined,
            letterSpacing: base.letterSpacing != null ? round(base.letterSpacing * m, 0.01) : undefined,
          };
  }
  return out;
}

/** Animation: short springs, ≤ 300 ms (respect Reduce Motion – Reanimated does by default). */
export const motion = {
  duration: 250,
  spring: { damping: 18, stiffness: 220, mass: 1 },
} as const;
