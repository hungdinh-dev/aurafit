import { useTranslation } from 'react-i18next';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±');

/** Locale-aware numbers of the Train tab v2 ("48,2" tấn, "17,6" giờ, "+21 %", "−0,6 kg", "16/11"). */
export function useTrainFormat() {
  const { t } = useTranslation('workout');
  const f = useFormat();
  return {
    f,
    int: (n: number) => f.num(n, 0),
    one: (n: number) => f.num(n, 1),
    tonnes: (kg: number) => f.num(kg / 1000, 1),
    hours: (min: number) => f.num(min / 60, 1),
    /** Signed percent change, "+21 %". */
    pct: (p: number) => `${sign(p)}${f.num(Math.abs(p), 0)} %`,
    /** Signed number, "+3", "−0,6". */
    signed: (v: number, digits = 0) => `${sign(v)}${f.num(Math.abs(v), digits)}`,
    kg: (v: number, digits = 1) => t('units.kg', { value: f.num(v, digits) }),
    kgDelta: (v: number) => `${sign(v)}${t('units.kg', { value: f.num(Math.abs(v), 1) })}`,
    dm: f.dayMonth,
    /** Narrow weekday of a local date: "T2" … "CN" / "M" … "S". */
    weekdayNarrow: (date: string) => new Intl.DateTimeFormat(f.locale, { weekday: 'narrow' }).format(dateFromLocal(date)),
    /** Week label under a bar: "16/11", or "Tuần này" for the current week. */
    week: (monday: string, current: boolean) => (current ? t('train.sheet.thisWeek') : f.dayMonth(monday)),
  };
}

export type TrainFormat = ReturnType<typeof useTrainFormat>;
