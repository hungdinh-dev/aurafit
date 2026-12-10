import { kv } from '@/lib/storage';
import { scaleTypography, typography } from '@/ui/theme';

import { applyThemePreference } from '../platform';
import { APPEARANCE_STORAGE_KEY, DEFAULT_APPEARANCE, parseAppearance, textSizeScale, useAppearance } from '../store';

jest.mock('@/lib/storage', () => {
  const store = new Map<string, string>();
  return {
    kv: {
      getString: (k: string) => store.get(k) ?? null,
      setString: (k: string, v: string) => void store.set(k, v),
    },
  };
});
jest.mock('../platform', () => ({ applyThemePreference: jest.fn() }));

describe('parseAppearance', () => {
  it('falls back to defaults for missing / broken data', () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{oops')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('null')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"theme":"purple","textSize":"huge","reduceTransparency":"yes"}')).toEqual(
      DEFAULT_APPEARANCE
    );
  });

  it('keeps valid fields', () => {
    expect(
      parseAppearance('{"theme":"dark","textSize":"xl","followSystemTextSize":false,"increaseContrast":true}')
    ).toEqual({ ...DEFAULT_APPEARANCE, theme: 'dark', textSize: 'xl', followSystemTextSize: false, increaseContrast: true });
  });
});

describe('useAppearance', () => {
  it('persists as JSON with a top-level "theme" (read by the inline script in public/index.html)', () => {
    useAppearance.getState().set('theme', 'light');
    useAppearance.getState().set('reduceTransparency', true);
    const saved = JSON.parse(kv.getString(APPEARANCE_STORAGE_KEY) ?? '{}');
    expect(APPEARANCE_STORAGE_KEY).toBe('aurafit.appearance');
    expect(saved).toEqual({ ...DEFAULT_APPEARANCE, theme: 'light', reduceTransparency: true });
    expect(applyThemePreference).toHaveBeenLastCalledWith('light');
  });
});

describe('scaleTypography', () => {
  it('is the base scale at 1×', () => {
    expect(scaleTypography(1)).toBe(typography);
  });

  it('applies a manual size (x-large = 21-pt body)', () => {
    const t = scaleTypography(textSizeScale('xl'));
    expect(t.body.fontSize).toBe(21);
    expect(t.footnote.fontSize).toBe(16);
    // big numbers stop at their cap (metricLarge × 1.3 max) – 21/17 ≈ 1.235 is under it
    expect(t.metricLarge.fontSize).toBe(64);
  });

  it('cancels the platform scale so the chosen size is exact', () => {
    const t = scaleTypography(1, 1.5);
    expect(t.body.fontSize).toBeCloseTo(11.5, 0);
    expect((t.body.fontSize ?? 0) * 1.5).toBeCloseTo(17, 0);
    // capped variant: RN applies min(1.5, 1.3) for metricLarge
    expect((t.metricLarge.fontSize ?? 0) * 1.3).toBeCloseTo(52, 0);
  });

  it('caps headings and numbers', () => {
    const t = scaleTypography(2);
    expect(t.body.fontSize).toBe(34);
    expect(t.largeTitle.fontSize).toBe(51); // 34 × 1.5
    expect(t.metric.fontSize).toBe(39); // 28 × 1.4 = 39.2 → 39
  });
});
