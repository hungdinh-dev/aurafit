import { colors as baseColors, composite, contrastRatio } from '@/ui/theme';

/**
 * Colour maths of the hand-picked accent (UI-05, board 40d). Pure, unit tested.
 * The hue stays what the user picked; only the lightness moves until text reads at least 4.5:1
 * (WCAG AA) on every background the app puts it on, separately for the dark and light themes.
 */

const MIN = 4.5;
/** Lightness step while searching (0.5 %): small enough to stay next to the picked colour. */
const STEP = 0.005;
export const TINT_SOFT_ALPHA = { dark: 0.16, light: 0.1 } as const;

export type Hsl = { h: number; s: number; l: number };

export function hslToHex({ h, s, l }: Hsl): string {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * v)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
}

/** `#RRGGBB` → hue 0–359, saturation and lightness 0–1. */
export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round(h * 60) % 360, s: d / (1 - Math.abs(2 * l - 1)), l };
}

/** `rgba()` of a `#RRGGBB` colour. */
export function withAlpha(color: string, alpha: number): string {
  const n = (i: number) => parseInt(color.slice(i, i + 2), 16);
  return `rgba(${n(1)},${n(3)},${n(5)},${alpha})`;
}

function walk(hex: string, direction: 1 | -1, reads: (color: string) => boolean): string {
  const { h, s, l } = hexToHsl(hex);
  let color = hex.toUpperCase();
  for (let x = l; !reads(color) && x >= 0 && x <= 1; ) {
    x += direction * STEP;
    color = hslToHex({ h, s, l: Math.min(1, Math.max(0, x)) });
  }
  return color;
}

export type DerivedAccent = {
  /** Fill and text on the dark theme. */
  dark: string;
  /** Fill (buttons, rings) on the light theme. */
  light: string;
  /** Text on the light theme: a little darker, it also sits on nested cards and soft chips. */
  lightText: string;
};

/** The readable shades of one picked colour. */
export function deriveAccent(hex: string): DerivedAccent {
  const d = baseColors.dark;
  const w = baseColors.light;
  const on = (color: string, ...backgrounds: string[]) => backgrounds.every((bg) => contrastRatio(color, bg) >= MIN);
  const softOver = (tint: string, alpha: number, ...backgrounds: string[]) =>
    backgrounds.map((bg) => composite(withAlpha(tint, alpha), bg));

  const dark = walk(hex, 1, (c) =>
    on(c, d.background, d.surface, d.surfaceNested, d.onTint, ...softOver(c, TINT_SOFT_ALPHA.dark, d.background, d.surface)),
  );
  const light = walk(hex, -1, (c) => on(c, w.background, w.surface, w.onTint));
  const lightText = walk(hex, -1, (c) =>
    on(c, w.background, w.surface, w.surfaceNested, ...softOver(light, TINT_SOFT_ALPHA.light, w.background, w.surface)),
  );
  return { dark, light, lightText };
}

/** Close to the red of warnings and Delete buttons: worth a hint, never a block. */
export function isNearDanger(hex: string): boolean {
  const { h, s } = hexToHsl(hex);
  return s > 0.4 && (h <= 12 || h >= 348);
}
