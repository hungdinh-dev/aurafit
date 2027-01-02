import { notifications, time } from '@aurafit/core';
import { useMemo } from 'react';

import { displaySessionName } from '../split';
import { useTrainingCalendar } from './useTrainingCalendar';

/**
 * WRK-48: the public holiday that starts tomorrow, when sessions are still planned on its days off
 * (after the user's changes). Null on every other day, and while the calendar is not fully loaded.
 */
export function useHolidayAhead(today: string): notifications.HolidayReminderFact | null {
  const holiday = time.holidayTomorrow(today);
  const { days, isReady } = useTrainingCalendar(holiday?.from ?? today, holiday?.to ?? today, today);
  return useMemo(() => {
    const fact = isReady ? notifications.holidayReminderFact(holiday, days) : null;
    return fact && { ...fact, name: displaySessionName(fact.name) };
  }, [holiday, days, isReady]);
}
