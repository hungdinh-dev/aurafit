/**
 * Shared calendar (NOT-03, board LC1): what each day shows. A note with a time is a block of half an hour
 * next to the training, one with only a day is counted above the hours, and the weekly meeting is a chip
 * on its Sunday. Pure, tested in `__tests__/model.test.ts`.
 */
import { notes as noteRules, time, type workout } from '@aurafit/core';

import type { Note, NoteFields } from '@/features/notes/rows';

import type { TimeBlock, TimeBlocks, UntimedSession } from './blocks';
import { MIN_BLOCK_MIN, isInView, viewStart, withLanes, type Laned, type TimeSpan, type TimedBlock } from './grid';

export interface NoteBlock extends TimedBlock {
  key: string;
  date: string;
  note: Note;
}

export type CalendarBlock = TimeBlock | NoteBlock;

export const isNoteBlock = <T extends CalendarBlock>(b: T): b is Extract<T, { note: Note }> => 'note' in b;

/** `due` = the meeting can be held now · `planned` = it comes on its Sunday. */
export type MeetingState = 'due' | 'planned';

/** What stands above the hours of a day, in this order. */
export type TopChip =
  | ({ kind: 'session' } & UntimedSession)
  | { kind: 'sport'; sport: string }
  | { kind: 'rest' }
  /** Notes without a time, open ones first. `open` = how many are left to do. */
  | { kind: 'notes'; notes: readonly Note[]; open: number }
  | { kind: 'meeting'; state: MeetingState };

export interface DayView {
  date: string;
  /** By time; those that overlap side by side. */
  blocks: Laned<CalendarBlock>[];
  chips: TopChip[];
}

export interface DayViewsInput {
  dates: readonly string[];
  training: TimeBlocks;
  byDate: ReadonlyMap<string, workout.CalendarDay>;
  notes: readonly Note[];
  meetings: ReadonlyMap<string, MeetingState>;
}

export function dayViews({ dates, training, byDate, notes, meetings }: DayViewsInput): DayView[] {
  return dates.map((date) => {
    const trained = training.blocks.filter((b) => b.date === date);
    const own = notes.filter((n) => n.date === date);
    const timed = own.flatMap((note): NoteBlock[] =>
      note.timeMin === null ? [] : [{ key: `n-${note.id}`, date, note, startMin: note.timeMin, minutes: MIN_BLOCK_MIN }]
    );
    const wholeDay = own.filter((n) => n.timeMin === null).sort(noteRules.compareNotes);
    const plan = byDate.get(date);
    const untimed = training.untimed.get(date);
    const sport = plan?.activities[0]?.sport;
    const meeting = meetings.get(date);

    const chips: TopChip[] = [];
    if (untimed) chips.push({ kind: 'session', ...untimed });
    if (sport) chips.push({ kind: 'sport', sport });
    if (plan?.inProgram && !plan.session && !sport && trained.length === 0) chips.push({ kind: 'rest' });
    if (wholeDay.length > 0) chips.push({ kind: 'notes', notes: wholeDay, open: wholeDay.filter((n) => n.doneAt === null).length });
    if (meeting) chips.push({ kind: 'meeting', state: meeting });
    return { date, blocks: withLanes<CalendarBlock>([...trained, ...timed]), chips };
  });
}

/** Notes of a day that have no time. */
export function wholeDayNotes(day: DayView | undefined): readonly Note[] {
  return day?.chips.find((c) => c.kind === 'notes')?.notes ?? [];
}

/** Dates with a meeting: the Sunday of the next one, and the one still open from last week. */
export function meetingDates(meeting: { due: { weekEnd: string } | null; next: string | null }): Map<string, MeetingState> {
  const out = new Map<string, MeetingState>();
  if (meeting.next) out.set(meeting.next, 'planned');
  if (meeting.due) out.set(meeting.due.weekEnd, 'due');
  return out;
}

export type NewNote = Pick<NoteFields, 'date' | 'timeMin' | 'remindBeforeMin'>;

/** A note started on a free hour. */
export function noteAtHour(date: string, hour: number): NewNote {
  return { date, timeMin: hour * 60, remindBeforeMin: 0 };
}

/**
 * A note started with "+": today when it is on screen, else the first day shown, at the next full hour.
 * After 23:00 no full hour is left, so it starts without a time.
 */
export function noteFromPlus(view: { anchor: string; span: TimeSpan }, now: { today: string; nowMin: number }): NewNote {
  const date = isInView(now.today, view.anchor, view.span) ? now.today : viewStart(view.anchor, view.span);
  const hour = Math.floor(now.nowMin / 60) + 1;
  return hour * 60 < time.MINUTES_PER_DAY ? noteAtHour(date, hour) : { date, timeMin: null, remindBeforeMin: null };
}
