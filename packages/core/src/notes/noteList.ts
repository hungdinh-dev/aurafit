/**
 * The list of notes (NOT-01): pasted lines, the groups and their order, what the card on Today shows,
 * and when a reminder is due. The groups, the hour before a note counts as late and 08:00 for a note
 * without a time are our own rules. Keep NOTE_TITLE_MAX, NOTE_REMINDERS and `reminderAt` in step with
 * supabase/migrations/20261229110000_notes.sql.
 */
import { addDays, compareDates, MINUTES_PER_DAY, type LocalDate } from '../time/dates';
import { cleanLine, NOTE_TITLE_MAX } from './text';

export { NOTE_TITLE_MAX } from './text';

/** A pasted list longer than this is cut (our own rule). */
const MAX_LINES = 30;
/** A timed note of today is late this long after its time (our own rule). */
const OVERDUE_AFTER_MIN = 60;

/** A bullet of a pasted list. A sign or a number that belongs to the text ("-5 kg", "1.5 kg") stays. */
const BULLET = /^(?:[•◦▪·*☐☑]|[-–—+](?!\d)|\d{1,2}[.)](?!\d)|\[[ xX]?\]) */;

/** One note per line: no bullets, no empty lines, at most 30 notes. */
export function splitNoteLines(text: string): string[] {
  const lines: string[] = [];
  for (const raw of text.split(/[\n\r\u2028\u2029]/)) {
    // Room for the bullets: one pasted line can be a whole page.
    let line = cleanLine(raw, 2 * NOTE_TITLE_MAX);
    for (let bullet = BULLET.exec(line); bullet; bullet = BULLET.exec(line)) line = line.slice(bullet[0].length);
    line = cleanLine(line, NOTE_TITLE_MAX);
    if (line !== '') lines.push(line);
    if (lines.length === MAX_LINES) break;
  }
  return lines;
}

export interface NoteLike {
  id: string;
  title: string;
  date: LocalDate | null;
  /** Minutes after midnight; null = the whole day. */
  timeMin: number | null;
  doneAt: string | null;
  createdAt: string;
}

export type NoteBucket = 'overdue' | 'today' | 'upcoming' | 'someday' | 'done';

export function noteBucket(note: NoteLike, now: { today: LocalDate; nowMin: number }): NoteBucket {
  return note.doneAt !== null ? 'done' : openBucket(note, now);
}

function openBucket(note: NoteLike, now: { today: LocalDate; nowMin: number }): Exclude<NoteBucket, 'done'> {
  if (note.date === null) return 'someday';
  const day = compareDates(note.date, now.today);
  if (day !== 0) return day < 0 ? 'overdue' : 'upcoming';
  return note.timeMin !== null && now.nowMin - note.timeMin > OVERDUE_AFTER_MIN ? 'overdue' : 'today';
}

/**
 * Order inside one group. With a date: oldest day first, then by clock, notes without a time last.
 * Without one: newest first. Done: last ticked first. Equal notes stay newest first, so a pasted list
 * keeps the order it was typed in (the app stamps its first line as the newest).
 */
export function compareNotes(a: NoteLike, b: NoteLike): number {
  if (a.doneAt !== null && b.doneAt !== null) return newestFirst(a.doneAt, b.doneAt) || byId(a, b);
  if (a.doneAt !== null || b.doneAt !== null) return a.doneAt === null ? -1 : 1;
  return compareOpen(a, b);
}

function compareOpen(a: NoteLike, b: NoteLike): number {
  if (a.date !== b.date) {
    if (a.date === null || b.date === null) return a.date === null ? 1 : -1;
    return compareDates(a.date, b.date);
  }
  if (a.timeMin !== b.timeMin) return (a.timeMin ?? MINUTES_PER_DAY) - (b.timeMin ?? MINUTES_PER_DAY);
  return newestFirst(a.createdAt, b.createdAt) || byId(a, b);
}

/** Timestamps come from the app ("…Z") and from Postgres ("…+00:00"), so they are compared as moments. */
function newestFirst(a: string, b: string): number {
  return Date.parse(b) - Date.parse(a) || 0;
}

function byId(a: NoteLike, b: NoteLike): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const CARD_ORDER: readonly NoteBucket[] = ['overdue', 'today', 'someday'];

/**
 * What the card on Today shows: late notes, the ones of today, then the ones without a date.
 * A note ticked in this visit (`keepDone`) stays where it was, so the list does not jump under the finger.
 */
export function todayNotes<T extends NoteLike>(
  notes: readonly T[],
  now: { today: LocalDate; nowMin: number },
  options: { limit: number; keepDone?: ReadonlySet<string> },
): { shown: T[]; /** Open notes of these three groups. */ open: number; /** All open notes. */ total: number } {
  const rows: { note: T; place: number }[] = [];
  let open = 0;
  let total = 0;
  for (const note of notes) {
    const isOpen = note.doneAt === null;
    if (isOpen) total++;
    else if (!options.keepDone?.has(note.id)) continue;
    const place = CARD_ORDER.indexOf(openBucket(note, now));
    if (place < 0) continue;
    if (isOpen) open++;
    rows.push({ note, place });
  }
  rows.sort((a, b) => a.place - b.place || compareOpen(a.note, b.note));
  return { shown: rows.slice(0, Math.max(0, options.limit)).map((r) => r.note), open, total };
}

/** Minutes before the note. */
export const NOTE_REMINDERS = [0, 10, 30, 60, 1440] as const;
export type NoteReminder = (typeof NOTE_REMINDERS)[number];
/** Notes with only a date are reminded at 08:00 (our own rule). */
export const NOTE_DAY_REMINDER_MIN = 8 * 60;

type When = { date: LocalDate | null; timeMin: number | null };

/** A note with a time is reminded at that time; the others stay quiet until the user asks for it. */
export function defaultReminder(note: When): NoteReminder | null {
  return note.date !== null && note.timeMin !== null ? 0 : null;
}

export function reminderChoices(note: When): NoteReminder[] {
  if (note.date === null) return [];
  return note.timeMin === null ? [0, 1440] : [...NOTE_REMINDERS];
}

/**
 * Local date and minute of the reminder; null when there is none. With `now` it follows the database
 * trigger to the end: a moment that has passed moves to the note's own time, and when that has passed
 * too there is no reminder.
 */
export function reminderAt(
  note: When & { remindBeforeMin: NoteReminder | null },
  now?: { today: LocalDate; nowMin: number },
): { date: LocalDate; minute: number } | null {
  if (note.date === null || note.remindBeforeMin === null) return null;
  const own = { date: note.date, minute: note.timeMin ?? NOTE_DAY_REMINDER_MIN };
  const total = own.minute - note.remindBeforeMin;
  const days = Math.floor(total / MINUTES_PER_DAY);
  const early = { date: addDays(note.date, days), minute: total - days * MINUTES_PER_DAY };
  if (!now) return early;
  const ahead = (at: { date: LocalDate; minute: number }) => (compareDates(at.date, now.today) || at.minute - now.nowMin) > 0;
  return ahead(early) ? early : ahead(own) ? own : null;
}
