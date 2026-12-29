import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';

import { dayName, type When } from './when';

/** A day further away also says its year (our own rule), or "5/3" would be taken for the next one. */
const FAR_DAYS = 300;

/** Days and times of notes in words: "ngày mai", "Thứ Bảy 2/1", "8:00, ngày mai". */
export function useNoteText() {
  const { t } = useTranslation(['notes', 'workout']);
  const f = useFormat();

  /** "2/1" */
  const shortDay = (date: time.LocalDate, today: time.LocalDate): string => {
    const isFar = Math.abs(time.diffDays(today, date)) > FAR_DAYS;
    return isFar ? `${f.dayMonth(date)}/${date.slice(0, 4)}` : f.dayMonth(date);
  };

  const day = (date: time.LocalDate, today: time.LocalDate): string => {
    const name = dayName(date, today);
    if (name !== 'other') return t(`day.${name}`);
    return t('workout:calendar.dayLabel', {
      weekday: t(`workout:calendar.weekdayLong.${time.isoWeekday(date)}`),
      date: shortDay(date, today),
    });
  };

  const when = ({ timeMin, date }: When, today: time.LocalDate): string => {
    const clock = timeMin === null ? '' : f.timeOfDay(timeMin);
    if (date === null) return clock;
    return clock ? t('when', { time: clock, day: day(date, today) }) : day(date, today);
  };

  return { day, shortDay, when, clock: f.timeOfDay };
}

/** The same words where they start a label: "Ngày mai". */
export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
