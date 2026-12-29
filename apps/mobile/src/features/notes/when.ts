/** Which day and time a row says. The words come from `useNoteText`. Pure – tested in `__tests__/when.test.ts`. */
import { time, type notes } from '@aurafit/core';

type LocalDate = time.LocalDate;

export type DayName = 'yesterday' | 'today' | 'tomorrow' | 'other';

export function dayName(date: LocalDate, today: LocalDate): DayName {
  const ahead = time.diffDays(today, date);
  return ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : ahead === -1 ? 'yesterday' : 'other';
}

export type When = { timeMin: number | null; date: LocalDate | null };
type Dated = Pick<notes.NoteLike, 'date' | 'timeMin'>;

/** The card on Today: a past day says the day, today says the time, a later day says both (board GC1). */
export function cardWhen(note: Dated, today: LocalDate): When {
  if (note.date === null) return { timeMin: null, date: null };
  const day = time.compareDates(note.date, today);
  if (day < 0) return { timeMin: null, date: note.date };
  return { timeMin: note.timeMin, date: day === 0 && note.timeMin !== null ? null : note.date };
}

/** The page: the header "Hôm nay" already says the day, the other groups do not (board GC3). */
export function listWhen(note: Dated, group: notes.NoteBucket): When {
  return { timeMin: note.timeMin, date: group === 'today' ? null : note.date };
}
