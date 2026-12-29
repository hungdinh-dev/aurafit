/**
 * What the shared calendar shows (NOT-03): training, notes and the weekly meeting of the days in view.
 * Only training decides between content and the error card; notes and the meeting may be missing. A failed
 * refresh keeps what is on screen.
 */
import { time } from '@aurafit/core';
import { useMemo, useState } from 'react';

import { useCardioSessions } from '@/features/health/cardio';
import { useNotes } from '@/features/notes/api';
import { useWeeklyMeeting } from '@/features/week/hooks';
import { useCanSync } from '@/features/workout/api';
import { usePastWorkouts } from '@/features/workout/calendar/api';
import { usualStartOf } from '@/features/workout/calendar/timeBlocks';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { deviceTimeZone } from '@/lib/locale';

import { buildTimeBlocks } from './blocks';
import { loadFrom, viewDates, type TimeSpan } from './grid';
import { dayViews, meetingDates } from './model';

export type CalendarStatus = 'ready' | 'loading' | 'error';

export function useCalendarData(anchor: string, span: TimeSpan, today: string) {
  const canSync = useCanSync();
  const dates = viewDates(anchor, span);
  const from = loadFrom(dates, today);
  const training = useTrainingCalendar(from, time.maxDate(today, dates[dates.length - 1]!), today);
  const past = usePastWorkouts(from);
  const cardio = useCardioSessions(from, today);
  const notes = useNotes();
  const meeting = useWeeklyMeeting();

  // Going further back, `past` still holds the days before: wait for the older ones.
  const isPastReady = past.data !== undefined && !past.isPlaceholderData;
  const isReady = !canSync || (training.isReady && isPastReady && cardio.data !== undefined);
  const isFetching = training.isLoading || past.isLoading || (past.isPlaceholderData && past.isFetching) || cardio.isLoading;
  // Notes and the meeting hold back the first paint only, so nothing moves when they arrive.
  const [isShown, setShown] = useState(false);
  if (isReady && !isShown && !notes.isLoading && !meeting.isLoading) setShown(true);
  const status: CalendarStatus = isReady && isShown ? 'ready' : isReady || isFetching ? 'loading' : 'error';

  const { program, byDate, sessionById, tagBySession } = training;
  const trainingBlocks = useMemo(() => {
    const timeZone = deviceTimeZone();
    return buildTimeBlocks({
      dates: viewDates(anchor, span),
      byDate,
      sessionById,
      tagBySession,
      split: program?.split ?? null,
      workouts: past.data ?? [],
      cardio: (cardio.data ?? []).map((c, i) => ({
        id: c.id ?? String(i),
        localDate: c.localDate,
        startedAt: c.startAt ?? null,
        minutes: Math.round(c.durationMin),
        activity: c.activity,
      })),
      usualMin: usualStartOf(past.data ?? [], timeZone),
      timeZone,
    });
  }, [anchor, span, byDate, sessionById, tagBySession, program, past.data, cardio.data]);

  return {
    status,
    /** The calendar was on screen before: its floating bar stays while other days load. */
    isShown,
    days: dayViews({ dates, training: trainingBlocks, byDate, notes: notes.notes, meetings: meetingDates(meeting) }),
    training,
    notes,
    retry: () => {
      training.refetch();
      void past.refetch();
      void cardio.refetch();
      if (!notes.ready) notes.refetch();
    },
  };
}
