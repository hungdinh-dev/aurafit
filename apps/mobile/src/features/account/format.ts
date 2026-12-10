/** Date formatting for the account screens (device time zone). */
import type { Language } from '@/i18n';

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export type WhenParts = { day: 'today' | 'yesterday' | 'date'; date: string; time: string };

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Parts for "Hôm nay 08:12" / "Hôm qua 23:41" / "09/12 23:41" (the screen adds the translated
 * "today" / "yesterday"). vi: dd/MM, en: "Dec 9"; another year adds the year. 24-hour time.
 * Built by hand: ICU data differs between Hermes, browsers and Node (vi-VN day+month is "09-12").
 */
export function whenParts(iso: string, language: Language, now: Date = new Date()): WhenParts {
  const d = new Date(iso);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = sameDay(d, now) ? 'today' : sameDay(d, yesterday) ? 'yesterday' : 'date';
  const otherYear = d.getFullYear() !== now.getFullYear();
  const date =
    language === 'vi'
      ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}${otherYear ? `/${d.getFullYear()}` : ''}`
      : new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          ...(otherYear ? { year: 'numeric' as const } : null),
        }).format(d);
  return { day, date, time };
}

/** "02/10/2026" (vi) / "Oct 2, 2026" (en). */
export function formatDate(iso: string | Date, language: Language): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (language === 'vi') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}
