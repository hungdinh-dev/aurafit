import { kv } from '@/lib/storage';
import { getAccentOverride } from '@/ui/accent';
import { colors, composite, contrastRatio } from '@/ui/theme';

import { ACCENT_CACHE_KEY, followAccount, paintCachedAccent, setPublishedAccent } from '../accentLayers';
import { deriveAccent, hexToHsl, hslToHex, isNearDanger } from '../color';
import { THEME_PRESETS, accentSourceOf, accentTokens, parseAccentChoice, presetOnScreen, type ThemeConfig } from '../theme';

const mockStore = new Map<string, string>();
jest.mock('@/lib/storage', () => ({
  kv: {
    getString: (k: string) => mockStore.get(k) ?? null,
    setString: (k: string, v: string) => void mockStore.set(k, v),
    remove: (k: string) => void mockStore.delete(k),
  },
}));

/** Lowest contrast of an accent over every pair the app draws (same pairs as contrast.test.ts). */
function worstRatio(choice: string): number {
  return Math.min(
    ...(['dark', 'light'] as const).flatMap((scheme) => {
      const c = { ...colors[scheme], ...accentTokens(accentSourceOf(choice), scheme) };
      return [
        ...[c.background, c.surface, c.surfaceNested, composite(c.tintSoft, c.surface), composite(c.tintSoft, c.background)].map((bg) =>
          contrastRatio(c.tintText, bg),
        ),
        contrastRatio(c.tint, c.background),
        contrastRatio(c.tint, c.surface),
        contrastRatio(c.onTint, c.tint),
      ];
    }),
  );
}

const published: ThemeConfig = { schema: 1, preset: 'blue', dark: { tint: '#5AB0FF' }, light: { tint: '#0062CC' } };
const darkTint = () => getAccentOverride().value?.dark.tint ?? colors.dark.tint;

describe('accent colours', () => {
  it.each(THEME_PRESETS.map((p) => p.key))('palette %s reads at 4.5:1 everywhere', (key) => {
    expect(worstRatio(key)).toBeGreaterThanOrEqual(4.5);
  });

  it('any hand-picked colour reads at 4.5:1 everywhere', () => {
    const failing: string[] = [];
    const channel = [0, 51, 102, 153, 204, 255].map((v) => v.toString(16).padStart(2, '0').toUpperCase());
    for (const r of channel) for (const g of channel) for (const b of channel) {
      if (worstRatio(`#${r}${g}${b}`) < 4.5) failing.push(`#${r}${g}${b}`);
    }
    expect(failing).toEqual([]);
  });

  it('keeps a colour that already reads, and the hue of one that does not', () => {
    const yellow = deriveAccent('#FFD400');
    expect(yellow.dark).toBe('#FFD400');
    expect(Math.abs(hexToHsl(yellow.light).h - hexToHsl('#FFD400').h)).toBeLessThanOrEqual(1);
  });

  it('converts between hex and hue', () => {
    expect(hexToHsl('#FF0000')).toEqual({ h: 0, s: 1, l: 0.5 });
    expect(hslToHex({ h: 240, s: 1, l: 0.5 })).toBe('#0000FF');
    expect(hexToHsl('#808080').s).toBe(0);
  });

  it('hints only near the warning red', () => {
    expect(isNearDanger('#E53935')).toBe(true);
    expect(isNearDanger('#FF9F45')).toBe(false);
    expect(isNearDanger('#808080')).toBe(false);
  });

  it('reads stored values; anything unknown follows the default', () => {
    expect(parseAccentChoice('violet')).toBe('violet');
    expect(parseAccentChoice('#B146C2')).toBe('#B146C2');
    expect([null, undefined, '', 'neon', '#b146c2', '#12G', 5].map(parseAccentChoice)).toEqual(Array(7).fill(null));
  });
});

describe('whose colour is painted', () => {
  beforeEach(() => {
    mockStore.clear();
    setPublishedAccent(null);
    followAccount(null, null);
  });

  it('each account keeps its own; signing out goes back to the default', () => {
    setPublishedAccent(published);
    followAccount('a', 'violet');
    expect(darkTint()).toBe('#A79FFF');
    followAccount(null, undefined);
    expect(darkTint()).toBe('#5AB0FF');
    expect(kv.getString(ACCENT_CACHE_KEY)).toBeNull();
    followAccount('b', 'orange');
    expect(darkTint()).toBe('#FF9F45');
    followAccount('c', null);
    expect(darkTint()).toBe('#5AB0FF');
  });

  it('an account that picked the mint keeps it when another default is published', () => {
    followAccount('a', 'aurafit');
    setPublishedAccent(published);
    expect(darkTint()).toBe(colors.dark.tint);
  });

  it('the next start paints the cached colour, but never for another account', () => {
    followAccount('a', '#B146C2');
    const saved = mockStore.get(ACCENT_CACHE_KEY)!;
    followAccount(null, null);
    mockStore.set(ACCENT_CACHE_KEY, saved);
    paintCachedAccent();
    const own = darkTint();
    expect(own).toBe(deriveAccent('#B146C2').dark);
    followAccount('a', undefined);
    expect(darkTint()).toBe(own);
    followAccount('b', undefined);
    expect(darkTint()).toBe(colors.dark.tint);
  });

  it('a broken cache is ignored', () => {
    mockStore.set(ACCENT_CACHE_KEY, '{oops');
    paintCachedAccent();
    expect(getAccentOverride().value).toBeNull();
  });
});

describe('palette shown as selected in quick settings (UI-08)', () => {
  it('is the account palette when one is chosen', () => {
    expect(presetOnScreen('violet', published)?.key).toBe('violet');
  });

  it('is the default palette while the account follows the default', () => {
    expect(presetOnScreen(null, null)?.key).toBe('aurafit');
    expect(presetOnScreen(null, published)?.key).toBe('blue');
  });

  it('is none for a hand-picked colour, of the account or of the default', () => {
    expect(presetOnScreen('#B146C2', published)).toBeNull();
    expect(presetOnScreen(null, { dark: { tint: '#123456' }, light: { tint: '#123456' } })).toBeNull();
  });
});
