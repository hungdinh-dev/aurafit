import type { time } from '@aurafit/core';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localNowMin, localToday } from '@/features/coach/lib/clock';

/** The user's day and minute, as the note rules in `@aurafit/core` take them. */
export type NoteNow = { today: time.LocalDate; nowMin: number };

export function readNow(at: Date = new Date()): NoteNow {
  return { today: localToday(at), nowMin: localNowMin(at) };
}

/** A note turns late at most this long after its time (our own rule). */
const CHECK_MS = 20_000;

/** `readNow()` kept up to date: every minute, and when the app comes back after a while. */
export function useNoteNow(): NoteNow {
  const [now, setNow] = useState(() => readNow());
  useEffect(() => {
    const refresh = () =>
      setNow((before) => {
        const next = readNow();
        return next.today === before.today && next.nowMin === before.nowMin ? before : next;
      });
    const timer = setInterval(refresh, CHECK_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return now;
}
