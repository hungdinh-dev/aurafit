/**
 * WCAG contrast of the theme tokens (design-language.md §3): text ≥ 4.5:1 on its intended
 * backgrounds, icons / control parts ≥ 3:1 – both themes, normal and Increase Contrast.
 */
import { workout } from '@aurafit/core';

import { VOLUME_COLORS } from '@/features/recovery/useRecovery';
import {
  colors,
  composite,
  contrastRatio,
  highContrastColors,
  readableTextOn,
  type ColorSchemeName,
  type ThemeColors,
} from '@/ui/theme';

// useRecovery pulls in the data layer and the UI kit; only its colour constants are needed here.
jest.mock('@/features/workout/api', () => ({}));
jest.mock('@/ui', () => ({ useTheme: () => ({}) }));

const TEXT = 4.5;
const GRAPHIC = 3;
const SCHEMES: ColorSchemeName[] = ['light', 'dark'];

type Pair = [label: string, fg: string, bg: string, min: number];

function pairs(c: ThemeColors): Pair[] {
  const out: Pair[] = [];
  const text = (name: string, fg: string, bgs: Record<string, string>) =>
    Object.entries(bgs).forEach(([b, bg]) => out.push([`${name} on ${b}`, fg, bg, TEXT]));
  const all = { background: c.background, surface: c.surface, surfaceNested: c.surfaceNested };
  const page = { background: c.background, surface: c.surface };

  text('label', c.label, all);
  text('secondaryLabel', c.secondaryLabel, all);
  text('tertiaryLabel', c.tertiaryLabel, page);
  text('tintText', c.tintText, all);
  text('tint', c.tint, page);
  text('destructive', c.destructive, page);
  text('warning', c.warning, page);
  text('success', c.success, page);
  text('streak', c.streak, page);
  text('shield', c.shield, page);
  out.push(['onTint on tint', c.onTint, c.tint, TEXT]);
  out.push(['destructive on destructiveSoft/surface', c.destructive, composite(c.destructiveSoft, c.surface), TEXT]);
  out.push(['label on warningSoft/surface', c.label, composite(c.warningSoft, c.surface), TEXT]);
  out.push(['tintText on tintSoft/surface', c.tintText, composite(c.tintSoft, c.surface), TEXT]);
  Object.entries(c.data).forEach(([k, v]) => out.push([`data.${k} on surface`, v, c.surface, TEXT]));
  Object.entries(c.aura).forEach(([k, v]) => out.push([`aura.${k} on surface`, v, c.surface, TEXT]));
  // Glass: only `label` text on it, worst case = the opposite photo colour underneath.
  out.push(['label on glass over white', c.label, composite(c.glassFallback, '#FFFFFF'), TEXT]);
  out.push(['label on glass over black', c.label, composite(c.glassFallback, '#000000'), TEXT]);
  // Non-text (WCAG 1.4.11)
  Object.entries(c.icon).forEach(([k, v]) => out.push([`white glyph on icon.${k}`, '#FFFFFF', v, GRAPHIC]));
  out.push(['separatorStrong on surface', c.separatorStrong, c.surface, GRAPHIC]);
  out.push(['tint (ring, switch) on surface', c.tint, c.surface, GRAPHIC]);
  out.push(['success (switch on) on surface', c.success, c.surface, GRAPHIC]);
  return out;
}

describe.each(SCHEMES)('%s tokens', (scheme) => {
  it.each(pairs(colors[scheme]))('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

describe.each(SCHEMES)('%s Increase Contrast tokens', (scheme) => {
  const c = highContrastColors[scheme];
  it.each(pairs(c))('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });
  it('tertiary text works on nested surfaces too', () => {
    expect(contrastRatio(c.tertiaryLabel, c.surfaceNested)).toBeGreaterThanOrEqual(TEXT);
  });
  it('separators are visible (≥ 3:1 on the card)', () => {
    expect(contrastRatio(c.separator, c.surface)).toBeGreaterThanOrEqual(GRAPHIC);
  });
  it('is stronger than the normal theme', () => {
    const n = colors[scheme];
    expect(contrastRatio(c.secondaryLabel, n.surface)).toBeGreaterThan(contrastRatio(n.secondaryLabel, n.surface));
  });
});

describe('heat-map tiles (MuscleMap)', () => {
  const tiles = [...Object.values(VOLUME_COLORS), ...Object.values(workout.RECOVERY_COLORS)];
  it.each(tiles)('text picked for %s reads ≥ 4.5:1', (bg) => {
    expect(contrastRatio(readableTextOn(bg), bg)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe('color math', () => {
  it('matches known WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#636366', '#FFFFFF')).toBeCloseTo(5.99, 2);
  });
  it('composites translucent colours', () => {
    expect(composite('rgba(0,0,0,0.5)', '#FFFFFF')).toBe('#808080');
    expect(composite('#FF0000', '#00FF00')).toBe('#FF0000');
  });
});
