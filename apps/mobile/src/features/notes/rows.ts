/** Notes as the app holds them, and the `notes` rows behind them. Pure – tested in `__tests__/rows.test.ts`. */
import { notes, time } from '@aurafit/core';
import type { Tables, TablesInsert, TablesUpdate } from '@aurafit/db';

export type Note = notes.NoteLike & { remindBeforeMin: notes.NoteReminder | null };

/** What the user can set. */
export type NoteFields = Pick<Note, 'title' | 'date' | 'timeMin' | 'remindBeforeMin'>;

export const NOTE_COLUMNS = 'id, title, due_date, due_time, remind_before_min, done_at, created_at';
export type NoteRow = Pick<
  Tables<'notes'>,
  'id' | 'title' | 'due_date' | 'due_time' | 'remind_before_min' | 'done_at' | 'created_at'
>;

const reminderOf = (min: number | null): notes.NoteReminder | null => notes.NOTE_REMINDERS.find((r) => r === min) ?? null;

export function noteFromRow(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    date: row.due_date,
    timeMin: row.due_time ? time.parseTimeOfDay(row.due_time) : null,
    remindBeforeMin: reminderOf(row.remind_before_min),
    doneAt: row.done_at,
    createdAt: row.created_at,
  };
}

/** A time needs a day and a reminder needs a day (also database checks). */
function fieldColumns(f: NoteFields): Required<Pick<TablesUpdate<'notes'>, 'title' | 'due_date' | 'due_time' | 'remind_before_min'>> {
  return {
    title: f.title.trim(),
    due_date: f.date,
    due_time: f.date && f.timeMin !== null ? time.formatTimeOfDay(f.timeMin) : null,
    remind_before_min: f.date ? f.remindBeforeMin : null,
  };
}

export function rowOfNote(note: Note): TablesInsert<'notes'> & { id: string } {
  return { id: note.id, ...fieldColumns(note), done_at: note.doneAt, created_at: note.createdAt };
}

export function updateOfNote(fields: NoteFields): TablesUpdate<'notes'> {
  return fieldColumns(fields);
}

/**
 * A note that is sent again keeps its id: when only the answer got lost, the server has it already and
 * must not add it twice.
 */
export function stableIds(newId: () => string): (fields: NoteFields) => string {
  const ids = new WeakMap<NoteFields, string>();
  return (fields) => {
    const id = ids.get(fields) ?? newId();
    ids.set(fields, id);
    return id;
  };
}

/** New notes in the order they were typed: the first line is the newest, so it stays on top. */
export function newNotes(list: readonly NoteFields[], now: Date, idOf: (fields: NoteFields) => string): Note[] {
  return list.map((fields, i) => ({
    ...fields,
    id: idOf(fields),
    doneAt: null,
    createdAt: new Date(now.getTime() - i).toISOString(),
  }));
}
