import { dateFromLocal, type Formatter } from '@/features/coach/lib/format';

/** "30/4/2027" (vi) / "4/30/2027" (en) for a "YYYY-MM-DD" local date. */
export function formatLocalDate(localDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric' }).format(dateFromLocal(localDate));
}

/** "−0,5" / "+3" with a real minus sign (0 stays unsigned). */
export function signedKg(kg: number, f: Formatter, digits = 1): string {
  if (kg === 0) return f.num(0, digits);
  return `${kg < 0 ? '−' : '+'}${f.num(Math.abs(kg), digits)}`;
}
