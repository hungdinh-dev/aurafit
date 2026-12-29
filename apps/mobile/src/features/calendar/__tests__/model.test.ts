import type { workout } from '@aurafit/core';

import type { Note } from '@/features/notes/rows';

import type { TimeBlock, TimeBlocks } from '../blocks';
import { gridHours } from '../grid';
import { dayViews, isNoteBlock, meetingDates, noteAtHour, noteFromPlus, wholeDayNotes, type DayViewsInput } from '../model';

const TUE = '2026-12-29';
const WED = '2026-12-30';

const note = (id: string, over: Partial<Note> = {}): Note => ({
  id,
  title: `Việc ${id}`,
  date: TUE,
  timeMin: null,
  remindBeforeMin: null,
  doneAt: null,
  createdAt: `2026-12-28T0${id.length}:00:00Z`,
  ...over,
});
const DONE = { doneAt: '2026-12-29T03:00:00Z' };

const pull = (over: Partial<TimeBlock> = {}): TimeBlock => ({
  key: 'p',
  date: TUE,
  state: 'planned',
  tag: 'pull',
  activity: null,
  startMin: 18 * 60 + 30,
  minutes: 60,
  estimated: false,
  sessionId: 's',
  workoutId: null,
  exerciseSlugs: [],
  sets: 0,
  ...over,
});

const planDay = (over: Partial<workout.CalendarDay> = {}) =>
  ({ date: TUE, status: 'upcoming', session: null, activities: [], inProgram: true, ...over }) as workout.CalendarDay;
const withSession = { session: { id: 's' } as workout.CalendarSession };

const views = (over: Partial<DayViewsInput> = {}) =>
  dayViews({ dates: [TUE, WED], training: { blocks: [], untimed: new Map() }, byDate: new Map(), notes: [], meetings: new Map(), ...over });
const trainingOf = (...blocks: TimeBlock[]): TimeBlocks => ({ blocks, untimed: new Map() });

describe('timed notes on the hours (NOT-03)', () => {
  it('draws a note half an hour high at its time, on its own day', () => {
    const [tue, wed] = views({ notes: [note('a', { timeMin: 1050 }), note('b', { date: WED, timeMin: 870 }), note('c'), note('d', { date: null })] });
    expect(tue!.blocks.map((b) => [b.key, b.startMin, b.minutes, b.lanes])).toEqual([['n-a', 1050, 30, 1]]);
    expect(wed!.blocks.map((b) => [b.key, b.startMin, b.minutes, b.lanes])).toEqual([['n-b', 870, 30, 1]]);
    expect(tue!.blocks.every(isNoteBlock)).toBe(true);
  });

  it('stands beside a session at the same time and leaves it alone otherwise', () => {
    const [tue] = views({ training: trainingOf(pull()), notes: [note('a', { timeMin: 1140 }), note('b', { timeMin: 1050 })] });
    expect(tue!.blocks.map((b) => [b.key, b.lane, b.lanes])).toEqual([
      ['n-b', 0, 1],
      ['p', 0, 2],
      ['n-a', 1, 2],
    ]);
  });

  it('puts two notes of the same minute side by side', () => {
    const [tue] = views({ notes: [note('a', { timeMin: 600 }), note('b', { timeMin: 600 })] });
    expect(tue!.blocks.map((b) => [b.lane, b.lanes])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it('keeps notes that are done', () => {
    const block = views({ notes: [note('a', { timeMin: 600, ...DONE })] })[0]!.blocks[0]!;
    expect(isNoteBlock(block) && block.note.doneAt).toBe(DONE.doneAt);
  });

  it('widens the hours for a note before 6:00 or after 22:00', () => {
    const [tue] = views({ notes: [note('a', { timeMin: 330 }), note('b', { timeMin: 1365 })] });
    expect(gridHours(tue!.blocks)).toEqual({ from: 5, to: 24 });
  });
});

describe('chips above the hours (NOT-03)', () => {
  const chips = (over: Partial<DayViewsInput> = {}, plan = planDay()) => views({ byDate: new Map([[TUE, plan]]), ...over })[0]!.chips;

  it('says rest only on a program day without training or sport', () => {
    expect(chips()).toEqual([{ kind: 'rest' }]);
    expect(chips({ training: trainingOf(pull({ state: 'done' })) })).toEqual([]);
    expect(chips({}, planDay(withSession))).toEqual([]);
    expect(chips({}, planDay({ inProgram: false }))).toEqual([]);
    expect(chips({ byDate: new Map() })).toEqual([]);
    const activities = [{ sport: 'football' }] as unknown as workout.DayActivity[];
    expect(chips({}, planDay({ activities }))).toEqual([{ kind: 'sport', sport: 'football' }]);
  });

  it('collects the notes without a time, open ones first, and counts what is left', () => {
    const notes = [note('done', DONE), note('a'), note('timed', { timeMin: 600 }), note('undated', { date: null }), note('w', { date: WED })];
    const [chip] = chips({ notes }, planDay(withSession));
    expect(chip).toMatchObject({ kind: 'notes', open: 1 });
    const [tue, wed] = views({ notes });
    expect(wholeDayNotes(tue).map((n) => n.id)).toEqual(['a', 'done']);
    expect(wholeDayNotes(wed).map((n) => n.id)).toEqual(['w']);
    expect(wholeDayNotes(undefined)).toEqual([]);
    expect(chips({ notes: [note('done', DONE)] }, planDay(withSession))).toMatchObject([{ kind: 'notes', open: 0 }]);
  });

  it('keeps training first, then notes, then the meeting', () => {
    const untimed: TimeBlocks['untimed'] = new Map([[TUE, { tag: 'pull', state: 'missed' }]]);
    expect(
      chips({ training: { blocks: [], untimed }, notes: [note('a')], meetings: new Map([[TUE, 'due']]) }, planDay({ ...withSession, status: 'missed' }))
    ).toMatchObject([{ kind: 'session', tag: 'pull', state: 'missed' }, { kind: 'notes', open: 1 }, { kind: 'meeting', state: 'due' }]);
  });
});

describe('weekly meeting (NOT-03)', () => {
  it('stands on the Sunday of the next one', () => {
    expect([...meetingDates({ due: null, next: '2027-01-03' })]).toEqual([['2027-01-03', 'planned']]);
    expect(meetingDates({ due: null, next: null }).size).toBe(0);
  });

  it('is due on its own Sunday, or still open from last week', () => {
    expect([...meetingDates({ due: { weekEnd: '2027-01-03' }, next: '2027-01-03' })]).toEqual([['2027-01-03', 'due']]);
    expect([...meetingDates({ due: { weekEnd: '2026-12-27' }, next: '2027-01-03' })]).toEqual([
      ['2027-01-03', 'planned'],
      ['2026-12-27', 'due'],
    ]);
  });
});

describe('a new note from the calendar (NOT-03)', () => {
  it('starts on the hour tapped', () => {
    expect(noteAtHour(WED, 16)).toEqual({ date: WED, timeMin: 960, remindBeforeMin: 0 });
  });

  it('starts today when today is on screen, else on the first day, at the next full hour', () => {
    const now = { today: TUE, nowMin: 16 * 60 + 20 };
    expect(noteFromPlus({ anchor: TUE, span: 3 }, now)).toEqual({ date: TUE, timeMin: 1020, remindBeforeMin: 0 });
    // The week starts on Monday, which is over.
    expect(noteFromPlus({ anchor: '2026-12-28', span: 7 }, now).date).toBe(TUE);
    expect(noteFromPlus({ anchor: '2027-01-06', span: 7 }, now).date).toBe('2027-01-04');
    expect(noteFromPlus({ anchor: '2027-01-20', span: 'month' }, now).date).toBe('2027-01-01');
  });

  it('starts without a time when no full hour is left', () => {
    expect(noteFromPlus({ anchor: TUE, span: 3 }, { today: TUE, nowMin: 23 * 60 + 5 })).toEqual({
      date: TUE,
      timeMin: null,
      remindBeforeMin: null,
    });
    expect(noteFromPlus({ anchor: TUE, span: 3 }, { today: TUE, nowMin: 22 * 60 + 59 }).timeMin).toBe(23 * 60);
  });
});
