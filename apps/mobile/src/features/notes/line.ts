/**
 * What a typed or pasted text means as notes, and what the user took back with × (board GC1).
 * The reading itself is `notes.parseNote`. Pure – tested in `__tests__/line.test.ts`.
 */
import { notes } from '@aurafit/core';

import type { NoteNow } from './now';
import type { NoteFields } from './rows';

/** Parts of the line that stay plain words. */
export type Skip = { date: boolean; time: boolean };
export const NO_SKIP: Skip = { date: false, time: false };

export type Line = {
  text: string;
  skip: Skip;
  /** The server refused it and it is in the field again. */
  isBack: boolean;
  /** Refused as well, while the field held something else. */
  unsaved: readonly NoteFields[];
};
export const EMPTY_LINE: Line = { text: '', skip: NO_SKIP, isBack: false, unsaved: [] };

export const cleared = (line: Line): Line => ({ ...EMPTY_LINE, unsaved: line.unsaved });

/** A refused line goes back into the field, unless the next one is being typed there. */
export function putBack(line: Line, sent: Pick<Line, 'text' | 'skip'>, note: NoteFields): Line {
  if (line.text.trim()) return withUnsaved(line, [note]);
  return { ...line, text: sent.text, skip: sent.skip, isBack: true };
}

export const withUnsaved = (line: Line, list: readonly NoteFields[]): Line => ({ ...line, unsaved: [...line.unsaved, ...list] });

/** Stands in for the words of the time: nobody types it and the parser leaves it where it is. */
const HOLE = '\uE000';

/** One note per line. `skip` belongs to the one line in the field, never to a pasted list. */
export function readNotes(text: string, now: NoteNow, skip: Skip = NO_SKIP): NoteFields[] {
  const lines = notes.splitNoteLines(text);
  return lines.map((line) => readLine(line, now, lines.length === 1 ? skip : NO_SKIP));
}

function readLine(line: string, now: NoteNow, skip: Skip): NoteFields {
  // A time cannot stand without its day, so taking back the day takes back both.
  if (skip.date) return fieldsOf(line, null, null);
  const read = notes.parseNote(line, now);
  if (skip.time && read.timeText !== null) return withoutTime(line, now, read, read.timeText);
  return fieldsOf(read.title, read.date, read.timeMin);
}

/** Reads the line again with the words of the time covered, then puts them back into the title. */
function withoutTime(line: string, now: NoteNow, read: notes.ParsedNote, words: string): NoteFields {
  // "19h30 đón con" means today only because of its time: that day goes with it.
  const date = read.dateText === null ? null : read.date;
  const again = notes.parseNote(line.replace(words, () => HOLE), now);
  const isClean = again.timeMin === null && again.date === date && again.title.includes(HOLE);
  return fieldsOf(isClean ? again.title.replace(HOLE, () => words) : line, date, null);
}

function fieldsOf(title: string, date: NoteFields['date'], timeMin: number | null): NoteFields {
  return { title, date, timeMin, remindBeforeMin: notes.defaultReminder({ date, timeMin }) };
}

/** A pasted list can hold more notes than `splitNoteLines` takes at once. */
export function isCut(text: string, taken: number): boolean {
  return text.split(/[\r\n\u2028\u2029]/).filter((line) => notes.splitNoteLines(line).length > 0).length > taken;
}
