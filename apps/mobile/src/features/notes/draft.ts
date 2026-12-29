/** The form of the note sheet (board GC2). Pure – tested in `__tests__/draft.test.ts`. */
import { notes, time } from '@aurafit/core';

import type { NoteNow } from './now';
import type { Note, NoteFields } from './rows';
import { dayName } from './when';

type LocalDate = time.LocalDate;
type Reminder = NoteFields['remindBeforeMin'];

export type Draft = {
  title: string;
  date: LocalDate | null;
  /** "Chọn ngày" is on: the month grid shows. */
  isPicking: boolean;
  isTimed: boolean;
  /** Kept while the time is off, so switching it on again brings it back. */
  clock: number | null;
  remind: Reminder;
};

export type DayChoice = 'none' | 'today' | 'tomorrow' | 'pick';
export const DAY_CHOICES: readonly DayChoice[] = ['none', 'today', 'tomorrow', 'pick'];

export function draftOf(fields: Partial<NoteFields>, now: NoteNow): Draft {
  const date = fields.date ?? null;
  const clock = date === null ? null : (fields.timeMin ?? null);
  const remind = fields.remindBeforeMin === undefined ? notes.defaultReminder({ date, timeMin: clock }) : fields.remindBeforeMin;
  return {
    title: fields.title ?? '',
    date,
    isPicking: date !== null && !['today', 'tomorrow'].includes(dayName(date, now.today)),
    isTimed: clock !== null,
    clock,
    remind,
  };
}

export function dayChoice(draft: Draft, now: NoteNow): DayChoice {
  if (draft.isPicking) return 'pick';
  if (draft.date === null) return 'none';
  const name = dayName(draft.date, now.today);
  return name === 'today' || name === 'tomorrow' ? name : 'pick';
}

/** "Chọn ngày" opens the grid and changes nothing until a day is tapped. */
export function withDay(draft: Draft, choice: DayChoice, now: NoteNow): Draft {
  if (choice === 'pick') return { ...draft, isPicking: true };
  const date = choice === 'none' ? null : choice === 'today' ? now.today : time.addDays(now.today, 1);
  return { ...draft, isPicking: false, date };
}

/** First time offered: 8:00, or the next full hour for a note of today (our own rule). */
const FIRST_CLOCK = 8 * 60;
function firstClock(date: LocalDate | null, now: NoteNow): number {
  const nextHour = (Math.floor(now.nowMin / 60) + 1) * 60;
  return date === now.today && nextHour < time.MINUTES_PER_DAY ? nextHour : FIRST_CLOCK;
}

/** Switching the time on or off also changes what "Nhắc" can be, so the reminder starts over. */
export function withTime(draft: Draft, isTimed: boolean, now: NoteNow): Draft {
  const clock = isTimed ? (draft.clock ?? firstClock(draft.date, now)) : draft.clock;
  const remind = notes.defaultReminder({ date: draft.date, timeMin: isTimed ? clock : null });
  return { ...draft, isTimed, clock, remind };
}

/** What gets saved: without a day there is no time and no reminder. */
export function fieldsOfDraft(draft: Draft): NoteFields {
  const { date } = draft;
  return {
    title: draft.title.trim(),
    date,
    timeMin: date !== null && draft.isTimed ? draft.clock : null,
    remindBeforeMin: date === null ? null : draft.remind,
  };
}

/** The chips under "Nhắc" in drawn order; null = "Không nhắc". */
export function reminderOptions(fields: NoteFields): Reminder[] {
  const choices = notes.reminderChoices(fields);
  return fields.timeMin === null ? [null, ...choices] : [...choices, null];
}

export type ReminderInfo =
  | { key: 'none' | 'done' | 'passed' }
  /** `at` as chosen · `dayBefore` the same clock one day earlier · `moved` to the note's own time · `was` it has already come. */
  | { key: 'at' | 'dayBefore' | 'moved' | 'was'; date: LocalDate; minute: number };

/**
 * The sentence under "Nhắc", from the same rule as the server (`notes.reminderAt`). `saved` is the note
 * as it is stored: the server plans again only when its day, time or reminder changes, so an untouched
 * reminder that has passed is not coming a second time.
 */
export function reminderInfo(fields: NoteFields, now: NoteNow, saved?: Note): ReminderInfo {
  if (fields.remindBeforeMin === null || fields.date === null) return { key: 'none' };
  if (saved && saved.doneAt !== null) return { key: 'done' };
  const first = notes.reminderAt(fields)!;
  const next = notes.reminderAt(fields, now);
  const isFirst = next !== null && next.date === first.date && next.minute === first.minute;
  if (!isFirst && saved && isSamePlan(saved, fields)) return { key: 'was', ...first };
  if (next === null) return { key: 'passed' };
  if (!isFirst) return { key: 'moved', ...next };
  const isDayBefore = fields.timeMin !== null && fields.remindBeforeMin === time.MINUTES_PER_DAY;
  return { key: isDayBefore ? 'dayBefore' : 'at', ...next };
}

/** Nothing was changed: "Lưu" then only closes the sheet. */
export function isSameNote(a: NoteFields, b: NoteFields): boolean {
  return a.title === b.title && isSamePlan(a, b);
}

function isSamePlan(a: NoteFields, b: NoteFields): boolean {
  return a.date === b.date && a.timeMin === b.timeMin && a.remindBeforeMin === b.remindBeforeMin;
}
