/** Reading a closed day's record when something was not logged. */
import { addDays, diffDays } from './localDate';
import { BACKFILL_DAYS } from './rules';
import type { DayRecord, Pillar } from './types';

/**
 * Whether the day says anything about this pillar on `asOf`. A pillar that was never logged says
 * nothing (it is not a miss). Food is the exception: after `BACKFILL_DAYS` a day without food counts
 * as a missed day, so stats still fall for someone who stopped logging.
 */
export function pillarKnown(record: DayRecord, pillar: Pillar, asOf: string): boolean {
  if (!record.missing?.includes(pillar)) return true;
  return pillar === 'nutrition' && isExpired(record.localDate, asOf);
}

/**
 * NUT-01: `localDate` and the day before were both logged below the safety floor. Either something
 * was not logged or the user eats too little: the app asks which. A day without food does not count.
 */
export function belowFloorTwoDays(days: readonly Pick<DayRecord, 'localDate' | 'criteria'>[], localDate: string): boolean {
  return [localDate, addDays(localDate, -1)].every((d) => days.some((r) => r.localDate === d && r.criteria.belowFloor));
}

/** The day can no longer be logged late: it has left the window of nightly recomputes. */
export function isExpired(localDate: string, asOf: string): boolean {
  return diffDays(localDate, asOf) >= BACKFILL_DAYS;
}
