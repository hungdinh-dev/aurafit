/**
 * One day of a schedule, for viewing only (WRK-40): from Lịch tập, the shared calendar and the
 * preview of Thiết lập lịch. The session with its time, exercises, sets × reps and load. A finished
 * day still links to its summary and a missed one to the log.
 */
import { useState } from 'react';

import { BottomSheet, GlassButton } from '@/ui';

import { loggedSets } from '../model';
import { useCalendarActions } from '../useCalendarActions';
import { movedTo } from '../placeSession';
import { useDayLabels } from '../useDayLabels';
import { DayDetailCard } from './DayDetailCard';
import type { WeekCalendar } from './ScheduleWeekParts';

export function DayViewSheet({
  date,
  calendar,
  today,
  onClose,
}: {
  /** Day shown; null = closed. */
  date: string | null;
  calendar: WeekCalendar;
  today: string;
  onClose: () => void;
}) {
  const labels = useDayLabels();
  const actions = useCalendarActions(labels);
  // Keep the last day rendered while the sheet slides out.
  const [shown, setShown] = useState(date);
  if (date && date !== shown) setShown(date);
  const day = shown ? (calendar.byDate.get(shown) ?? null) : null;
  return (
    <BottomSheet
      visible={date !== null}
      onClose={onClose}
      title={labels.t('schedule.dayView')}
      maxHeight={0.9}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={labels.t('state.close')} onPress={onClose} />}>
      {day ? (
        <DayDetailCard
          day={day}
          today={today}
          session={day.session ? (calendar.sessionById.get(day.session.id) ?? null) : null}
          doneSets={loggedSets(day, calendar.done)}
          baseName={day.baseSession?.name ?? null}
          movedTo={movedTo(day, calendar.overrides ?? [], calendar.sessionById)}
          labels={labels}
          range={null}
          onSummary={(id) => {
            onClose();
            actions.onSummary(id);
          }}
          onLogPast={(d) => {
            onClose();
            actions.onLogPast(d);
          }}
        />
      ) : null}
    </BottomSheet>
  );
}
