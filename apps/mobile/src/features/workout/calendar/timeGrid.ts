/**
 * Start times of planned sessions: Postgres `time` ↔ minutes after midnight. The hour grid itself is
 * the shared calendar's (`features/calendar/grid.ts`). Tested in `__tests__/timeGrid.test.ts`.
 */
import { time } from '@aurafit/core';

/** 'HH:MM' / 'HH:MM:SS' → minutes after midnight; null when empty or invalid. */
export function clockToMin(value: string | null | undefined): number | null {
  if (!value) return null;
  try {
    return time.parseTimeOfDay(value);
  } catch {
    return null;
  }
}

/** Minutes after midnight → Postgres `time` ('HH:MM:00'). */
export function minToClock(minutes: number): string {
  return `${time.formatTimeOfDay(minutes)}:00`;
}
