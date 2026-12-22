import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { dateFromLocal } from '@/features/coach/lib/format';
import { useWeightFormat } from '@/features/health/components/weightBits';
import { deviceTimeZone } from '@/lib/locale';

import type { BodyScan } from './model';
import type { ChangeKey } from './view';

/** Words and numbers of the body pages. */
export function useBodyFormat() {
  const f = useWeightFormat();
  const { t } = useTranslation('body');
  const fullDate = new Intl.DateTimeFormat(f.locale, { day: 'numeric', month: 'numeric', year: 'numeric' });
  const date = (d: time.LocalDate) => fullDate.format(dateFromLocal(d));
  const minus = (s: string) => s.replace('-', '−');
  /** Visceral level and waist are read in whole or half steps, the rest with one decimal. */
  const value = (key: ChangeKey | 'weightKg', v: number) => (key === 'visceralLevel' || key === 'waistCm' ? f.num(v, 1) : f.one(v));
  return {
    ...f,
    t,
    /** "19/12/2026". */
    date,
    /** "T7 19/12/2026". */
    dayDate: (d: time.LocalDate) => t('dayDate', { wd: f.wd(d), date: date(d) }),
    clockOf: (s: BodyScan) => time.formatTimeOfDay(time.localMinutesOfDay(s.measuredAt, deviceTimeZone())),
    value,
    signedValue: (key: ChangeKey | 'weightKg', v: number) =>
      key === 'visceralLevel' || key === 'waistCm' ? (v > 0 ? '+' : '') + minus(f.num(v, 1)) : f.signed(v),
    /** Muscle and fat of one region: two decimals under 20 kg, as the sheets print them. */
    region: (v: number) => f.num(v, v >= 20 ? 1 : 2),
    /** Unit of a change: body-fat % moves in points. */
    diffUnit: (key: ChangeKey | 'weightKg') => t(`diffUnit.${key}`),
    unit: (key: ChangeKey | 'weightKg') => t(`unit.${key}`),
  };
}
export type BodyFormat = ReturnType<typeof useBodyFormat>;
