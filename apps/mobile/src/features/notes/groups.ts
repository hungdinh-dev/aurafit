/** Which notes the card and the page show, and in what order. Pure – tested in `__tests__/groups.test.ts`. */
import { notes } from '@aurafit/core';

import { localToday } from '@/features/coach/lib/clock';

import type { NoteNow } from './now';
import type { Note } from './rows';

/** What happened since the screen came into view: those rows stay where the user left them. */
export type Visit = {
  ticked: ReadonlySet<string>;
  /** When the last note was added (ms); null = none yet. */
  addedAt: number | null;
};
export const NEW_VISIT: Visit = { ticked: new Set(), addedAt: null };

/** Open notes on the card (board GC1). */
const CARD_ROWS = 3;
/** Finished notes in the folded list (our own rule). */
export const DONE_ROWS = 50;

export type CardSub = { key: 'left' | 'later'; count: number } | { key: 'allDone' } | null;

/**
 * The rows of the card on Today. A row ticked in this visit stays and does not use up one of the three
 * places, so the next open note comes up under it. The last note added shows on top when it would
 * not be on the card otherwise (tomorrow, or after three others): the user sees where it went.
 */
export function cardView(list: readonly Note[], now: NoteNow, visit: Visit): { rows: Note[]; sub: CardSub } {
  const { shown, open, total } = notes.todayNotes(list, now, { limit: list.length, keepDone: visit.ticked });
  const rows: Note[] = [];
  let places = CARD_ROWS;
  for (const note of shown) {
    if (note.doneAt === null && places-- <= 0) continue;
    rows.push(note);
  }
  const added = lastAdded(list, visit);
  if (added && !rows.includes(added)) rows.unshift(added);
  return { rows, sub: cardSub(list, open, total - open, now) };
}

function lastAdded(list: readonly Note[], { ticked, addedAt }: Visit): Note | null {
  if (addedAt === null) return null;
  let last: Note | null = null;
  for (const note of list) {
    if (note.doneAt !== null && !ticked.has(note.id)) continue;
    const at = Date.parse(note.createdAt);
    if (at >= addedAt && (last === null || at > Date.parse(last.createdAt))) last = note;
  }
  return last;
}

function cardSub(list: readonly Note[], open: number, later: number, now: NoteNow): CardSub {
  if (open > 0) return { key: 'left', count: open };
  if (later > 0) return { key: 'later', count: later };
  return list.some((n) => n.doneAt !== null && localToday(new Date(n.doneAt)) === now.today) ? { key: 'allDone' } : null;
}

export type OpenGroup = Exclude<notes.NoteBucket, 'done'>;
const OPEN_GROUPS: readonly OpenGroup[] = ['overdue', 'today', 'upcoming', 'someday'];

/** The groups of `/notes` that have something in them, and what is done. */
export function pageView(
  list: readonly Note[],
  now: NoteNow,
  ticked: ReadonlySet<string>,
): { groups: { key: OpenGroup; notes: Note[] }[]; done: Note[]; doneCount: number } {
  const place = (note: Note): Note => (note.doneAt !== null && ticked.has(note.id) ? { ...note, doneAt: null } : note);
  const sorted = [...list].sort((a, b) => notes.compareNotes(place(a), place(b)));
  const inGroup = (key: notes.NoteBucket) => sorted.filter((n) => notes.noteBucket(place(n), now) === key);
  const done = inGroup('done');
  return {
    groups: OPEN_GROUPS.map((key) => ({ key, notes: inGroup(key) })).filter((g) => g.notes.length > 0),
    done: done.slice(0, DONE_ROWS),
    doneCount: done.length,
  };
}

/** Late notes are red. Ticked ones are not late any more. */
export function isLate(note: Note, now: NoteNow): boolean {
  return notes.noteBucket(note, now) === 'overdue';
}
