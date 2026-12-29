import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { useTheme } from '@/ui';

import type { CheckinPart } from './form';

/** The user's text size against the default one, for sizes and widths the kit has no text style for. */
export function useTextScale(): number {
  const { typography } = useTheme();
  return (typography.headline.fontSize ?? 17) / 17;
}

/** "cân nặng, giấc ngủ và cảm giác" */
export function usePartsText() {
  const { t } = useTranslation('checkin');
  return (parts: readonly CheckinPart[]): string => {
    const [a = '', b, c] = parts.map((part) => t(`part.${part}`));
    if (b === undefined) return a;
    return c === undefined ? t('list.two', { a, b }) : t('list.three', { a, b, c });
  };
}

/** "7 giờ 10" */
export function useSleepText() {
  const { t } = useTranslation('checkin');
  const f = useFormat();
  return (minutes: number): string => {
    const { h, m } = f.hm(minutes);
    return m === 0 ? t('sleep.hours', { h }) : t('sleep.duration', { h, m });
  };
}
