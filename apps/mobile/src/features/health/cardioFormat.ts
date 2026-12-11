import { health } from '@aurafit/core';

import { dateFromLocal, type Formatter } from '@/features/coach/lib/format';
import type { ThemeColors } from '@/ui';

/** Zone colours: data colours only (chart use), cool → warm, always paired with a text label. */
export function zoneColor(colors: ThemeColors, zone: health.HrZone): string {
  switch (zone) {
    case 1:
      return colors.tertiaryLabel;
    case 2:
      return colors.data.carb;
    case 3:
      return colors.data.fiber;
    case 4:
      return colors.data.fat;
    case 5:
      return colors.aura.red;
  }
}

const capitalize = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** "7/12 – 13/12" · "Tháng 12 năm 2026" · "10/2026 – 12/2026". */
export function periodLabel(period: health.CardioPeriod, f: Formatter): string {
  if (period.kind === 'week') return `${f.dayMonth(period.start)} – ${f.dayMonth(period.end)}`;
  if (period.kind === 'month') {
    return capitalize(new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(dateFromLocal(period.start)));
  }
  const monthYear = new Intl.DateTimeFormat(f.locale, { month: 'numeric', year: 'numeric' });
  return `${monthYear.format(dateFromLocal(period.start))} – ${monthYear.format(dateFromLocal(period.end))}`;
}

/** Bar label: weekday in a week, day number in a month, week start for weekly bars. */
export function bucketLabel(bucket: health.CardioBucket, period: health.CardioPeriod, f: Formatter): string {
  const d = dateFromLocal(bucket.start);
  if (period.kind === 'week') return new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(d);
  if (period.kind === 'month') return new Intl.DateTimeFormat(f.locale, { day: 'numeric' }).format(d);
  return f.dayMonth(bucket.start);
}

/** "Th 2, 7/12" – weekday + day/month of a session. */
export function sessionDate(localDate: string, f: Formatter): string {
  return new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'numeric' }).format(dateFromLocal(localDate));
}

/** Pace parts with zero-padded seconds ("5", "07"). */
export function paceParts(minPerKm: number): { min: string; sec: string } {
  const p = health.splitPace(minPerKm);
  return { min: String(p.min), sec: String(p.sec).padStart(2, '0') };
}

/** km with up to 2 decimals in the current locale. */
export function km(f: Formatter, meters: number): string {
  return f.num(meters / 1000, meters >= 100_000 ? 0 : meters >= 10_000 ? 1 : 2);
}
