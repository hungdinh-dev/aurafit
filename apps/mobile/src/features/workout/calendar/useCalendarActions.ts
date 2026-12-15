import type { workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import { dialog, haptics } from '@/ui';

import { useUndoDayChange } from './api';
import type { DayLabels } from './useDayLabels';

/** Navigation + undo for the day cards of the week strip and the month calendar. */
export function useCalendarActions(labels: DayLabels) {
  const { t } = labels;
  const undo = useUndoDayChange();
  return {
    undoing: undo.isPending,
    onChange: (date: string) => router.push(`/workout/day-change?date=${date}` as Href),
    onSummary: (id: string) => router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: id } }),
    onLogPast: (date: string) => router.push(`/workout/log-past?date=${date}` as Href),
    onEditRecurring: (id: string) => router.push(`/workout/recurring?id=${id}` as Href),
    onAddRecurring: () => router.push('/workout/recurring' as Href),
    onUndo: (o: workout.CalendarOverride) =>
      undo.mutate(o, {
        onSuccess: () => {
          haptics.success();
          AccessibilityInfo.announceForAccessibility(t('calendar.undone'));
        },
        onError: () => {
          haptics.error();
          void dialog.notify({ title: t('calendar.undoError') });
        },
      }),
  };
}
