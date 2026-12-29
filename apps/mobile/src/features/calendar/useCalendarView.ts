import { useState } from 'react';

import { kv } from '@/lib/storage';

import { anchorForSpan, parseSpan, shiftAnchor, type TimeSpan } from './grid';

const SPAN_KEY = 'aurafit.calendar.span';

/** Which days are on screen. It opens on today, with the number of days last chosen on this device. */
export function useCalendarView(today: string) {
  const [span, setSpan] = useState<TimeSpan>(() => parseSpan(kv.getString(SPAN_KEY)));
  const [anchor, setAnchor] = useState(today);
  return {
    span,
    /** A date of the view: its first day, or any day of the week or month shown. */
    anchor,
    move: (direction: -1 | 1) => setAnchor(shiftAnchor(anchor, span, direction)),
    goToday: () => setAnchor(today),
    changeSpan: (next: TimeSpan) => {
      kv.setString(SPAN_KEY, String(next));
      setAnchor(anchorForSpan(anchor, span, today));
      setSpan(next);
    },
    /** A day of the month: its week, without remembering "week" as the user's choice. */
    openWeek: (date: string) => {
      setAnchor(date);
      setSpan(7);
    },
  };
}
