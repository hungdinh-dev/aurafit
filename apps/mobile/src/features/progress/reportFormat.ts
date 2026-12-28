/** Texts shared by the weekly report (WRK-44) and the muscle strength screens (WRK-45). */
import { time, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { useCatalogNames } from '@/features/workout/catalog';
import { localeOf } from '@/features/workout/format';

import { useMetricFormat } from './strength';

/** "+17 %", "−8 %", "±0 %". */
export function signedPct(pct: number, num: (v: number, digits?: number) => string): string {
  // Half rounds away from zero on both sides, so −7.5 and +7.5 read the same.
  const v = Math.sign(pct) * Math.round(Math.abs(pct));
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${num(Math.abs(v), 0)} %`;
}

/** "40 → 60 → 55", the middle left out when there are more than four values. */
export function sequence(values: readonly string[]): string {
  const shown = values.length > 4 ? [values[0]!, '…', ...values.slice(-2)] : values;
  return shown.join(' → ');
}

export function useReportFormat() {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const mf = useMetricFormat();
  const loc = localeOf(mf.fmt.language);
  const num = mf.fmt.num;
  const date = (d: string) => new Date(`${d}T00:00:00`);
  const dayMonth = (d: string) => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'numeric' }).format(date(d));
  return {
    t,
    names,
    mf,
    num,
    dayMonth,
    /** "21 – 27/12", or "28/12 – 3/1" across two months (day first only in Vietnamese). */
    week(monday: string): string {
      const end = time.addDays(monday, 6);
      const sameMonth = monday.slice(0, 7) === end.slice(0, 7);
      return sameMonth && mf.fmt.language === 'vi' ? `${Number(monday.slice(8))} – ${dayMonth(end)}` : `${dayMonth(monday)} – ${dayMonth(end)}`;
    },
    duration(minutes: number): string {
      const h = Math.floor(minutes / 60);
      return h > 0 ? t('weekReport.hours', { h, m: String(minutes % 60).padStart(2, '0') }) : t('units.minutes', { count: minutes });
    },
    /** "Bụng", "Bụng và Bắp chân", "Bụng, Bắp chân và 2 nhóm khác". */
    muscles(list: readonly workout.MuscleCode[]): string {
      const all = list.map((m, i) => (i === 0 ? names.muscle(m) : lower(names.muscle(m))));
      if (all.length <= 2) return all.join(t('weekReport.and'));
      return t('weekReport.andMore', { names: all.slice(0, 2).join(', '), count: all.length - 2 });
    },
    pct: (v: number) => signedPct(v, num),
  };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
