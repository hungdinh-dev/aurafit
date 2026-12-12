import type { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { localToday } from '@/features/coach/lib/clock';
import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useAccountStart } from '@/features/today/useSelectedDay';

import { resolveLogDate } from './logDate';

type LocalDate = time.LocalDate;

/**
 * The past day an add-food screen logs for, from its `date` route param (Today "Ghi bù bữa ăn"):
 * checked against today and the account start; `null` = today.
 */
export function useLogDate(raw: string | string[] | undefined): LocalDate | null {
  const minDay = useAccountStart();
  return resolveLogDate(raw, localToday(), minDay);
}

/** "Ghi cho Thứ Năm, 10/12" under the title while logging for a past day; `null` for today. */
export function useLogDayLabel(logDate: LocalDate | null): string | null {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  if (!logDate) return null;
  const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(dateFromLocal(logDate));
  return t('add.forDay', { weekday: weekday.charAt(0).toLocaleUpperCase() + weekday.slice(1), date: f.dayMonth(logDate) });
}
