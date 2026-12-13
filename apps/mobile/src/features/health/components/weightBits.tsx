import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useTheme, type ThemeColors } from '@/ui';

import type { Direction, Tone } from '../weightTrendView';

/** Small line glyphs of the weight trend board (24-pt grid, round caps). */
const GLYPHS = {
  down: 'M3 7l6 6 4-4 8 8M21 11v6h-6',
  up: 'M3 17l6-6 4 4 8-8M21 13V7h-6',
  flat: 'M4 12h16M16 8l4 4-4 4',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  drop: 'M12 3.5s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z',
  salt: 'M8 10h8l-1 10.5H9zM9 10l1.2-5.5h3.6L15 10M11 7.5h.01M13 7.5h.01',
  grain:
    'M12 21V9M12 13c-3 0-4.5-2-4.5-4.5C10.5 8.5 12 10.5 12 13zM12 13c3 0 4.5-2 4.5-4.5-3 0-4.5 2-4.5 4.5zM12 8.5c-1.8-1-1.8-3.5 0-5 1.8 1.5 1.8 4 0 5z',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
} as const;

export type GlyphName = keyof typeof GLYPHS;

// react-native-svg forwards props to the DOM on web: hide with aria-hidden there (as LineIcon does).
const decorativeSvgProps =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const);

/** Decorative line glyph (hidden from screen readers). */
export function Glyph({ name, size = 14, color, strokeWidth = 2.2 }: { name: GlyphName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...decorativeSvgProps}>
      <Path d={GLYPHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export const directionGlyph = (d: Direction | null): GlyphName => (d === 'down' ? 'down' : d === 'up' ? 'up' : 'flat');
export const changeGlyph = (kg: number): GlyphName => (kg <= -0.05 ? 'down' : kg >= 0.05 ? 'up' : 'flat');

/** Foreground + soft background of a tone: good = mint, warn = warm, neutral = grey. */
export function toneColors(tone: Tone, colors: ThemeColors): { fg: string; soft: string } {
  if (tone === 'good') return { fg: colors.tintText, soft: colors.tintSoft };
  if (tone === 'warn') return { fg: colors.warning, soft: colors.warningSoft };
  return { fg: colors.secondaryLabel, soft: colors.fill };
}

/** Number / date formatting of the weight page (always one decimal: "73,6"). */
export function useWeightFormat() {
  const f = useFormat();
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const nf = new Intl.NumberFormat(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const one = (v: number) => nf.format(Math.round(v * 10) / 10);
  const signed = (v: number) => (Math.round(v * 10) === 0 ? '' : v > 0 ? '+' : '−') + one(Math.abs(v));
  const dm = (d: string) => f.dayMonth(d);
  const wd = (d: string) => t(`weightTrend.wd.${time.isoWeekday(d)}`);
  const dayLabel = (d: string) => t('weightTrend.dayLabel', { wd: wd(d), date: dm(d) });
  const weekRange = (start: string, end: string) => {
    const a = dateFromLocal(start);
    const b = dateFromLocal(end);
    const from = f.locale === 'vi-VN' && a.getMonth() === b.getMonth() ? String(a.getDate()) : dm(start);
    return t('weightTrend.weekRange', { from, to: dm(end) });
  };
  return { ...f, one, signed, dm, wd, dayLabel, weekRange, tone: (tone: Tone) => toneColors(tone, colors) };
}

export type WeightFormat = ReturnType<typeof useWeightFormat>;
