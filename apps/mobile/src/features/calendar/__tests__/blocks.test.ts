import type { workout } from '@aurafit/core';

import type { PlanSession } from '@/features/workout/api';
import type { PastWorkout } from '@/features/workout/calendar/timeBlocks';
import type { SplitTag } from '@/features/workout/split';

import { buildTimeBlocks, pastTag, programTags, type TimeBlocksInput } from '../blocks';

const TZ = 'Asia/Ho_Chi_Minh';

const session = (id: string, name: string, over: Partial<PlanSession> = {}): PlanSession => ({
  id,
  weekNo: 1,
  dayOfWeek: 1,
  name,
  isDeload: false,
  rotationIndex: null,
  exercises: [],
  startTime: null,
  remindBeforeMin: null,
  ...over,
});

const day = (date: string, status: workout.CalendarDay['status'], sessionId: string | null) =>
  [date, { date, status, session: sessionId ? { id: sessionId } : null, inProgram: true } as unknown as workout.CalendarDay] as const;

const past = (id: string, localDate: string, startedAt: string, endedAt: string | null, plannedName: string | null = null): PastWorkout => ({
  id,
  localDate,
  startedAt,
  endedAt,
  plannedName,
  exerciseSlugs: [],
  sets: 0,
});

const input = (over: Partial<TimeBlocksInput>): TimeBlocksInput => ({
  dates: ['2026-12-21'],
  byDate: new Map(),
  sessionById: new Map(),
  tagBySession: new Map(),
  split: 'ppl',
  workouts: [],
  cardio: [],
  usualMin: null,
  timeZone: TZ,
  ...over,
});

describe('training on the calendar (WRK-37)', () => {
  it('draws a past workout outside the program, at its real local time', () => {
    const { blocks } = buildTimeBlocks(
      input({ dates: ['2026-12-17'], workouts: [past('w1', '2026-12-17', '2026-12-17T11:10:00Z', '2026-12-17T12:05:00Z')] })
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ state: 'done', startMin: 18 * 60 + 10, minutes: 55, workoutId: 'w1', estimated: false });
  });

  it('counts a workout as the planned session of its day', () => {
    const { blocks } = buildTimeBlocks(
      input({
        byDate: new Map([day('2026-12-21', 'done', 's1')]),
        sessionById: new Map([['s1', session('s1', 'Push', { startTime: '18:00:00' })]]),
        workouts: [past('w1', '2026-12-21', '2026-12-21T12:00:00Z', '2026-12-21T13:00:00Z', 'Push')],
      })
    );
    expect(blocks.map((b) => b.state)).toEqual(['done']);
  });

  it('keeps the set time, else the usual time flagged as estimated, else no time', () => {
    const byDate = new Map([day('2026-12-21', 'missed', 's1'), day('2026-12-22', 'upcoming', 's2')]);
    const sessionById = new Map([
      ['s1', session('s1', 'Push', { startTime: '18:00:00' })],
      ['s2', session('s2', 'Pull')],
    ]);
    const dates = ['2026-12-21', '2026-12-22'];
    const usual = buildTimeBlocks(input({ dates, byDate, sessionById, usualMin: 1180 }));
    expect(usual.blocks.map((b) => [b.state, b.startMin, b.estimated])).toEqual([
      ['missed', 1080, false],
      ['planned', 1180, true],
    ]);
    expect(usual.untimed.size).toBe(0);
    const unknown = buildTimeBlocks(input({ dates, byDate, sessionById }));
    expect(unknown.blocks).toHaveLength(1);
    expect(unknown.untimed.get('2026-12-22')).toEqual({ tag: 'pull', state: 'planned' });
  });

  it('draws cardio at its time and leaves out one without a time', () => {
    const cardio = { localDate: '2026-12-21', minutes: 30, activity: 'walk' };
    const { blocks } = buildTimeBlocks(
      input({ cardio: [{ id: 'a', startedAt: '2026-12-21T11:30:00Z', ...cardio }, { id: 'b', startedAt: null, ...cardio }] })
    );
    expect(blocks.map((b) => [b.key, b.state, b.startMin, b.activity])).toEqual([['c-a', 'done', 18 * 60 + 30, 'walk']]);
  });

  it('names a free workout by the muscles trained', () => {
    expect(pastTag({ plannedName: 'Pull', exerciseSlugs: [] }, 'ppl')).toBe('pull');
  });
});

describe('what the program trains (NOT-03)', () => {
  it('names each kind of session once, in the order of the week', () => {
    const sessions = [
      session('legs2', 'Legs', { weekNo: 2, dayOfWeek: 1 }),
      session('legs', 'Legs', { dayOfWeek: 5 }),
      session('push', 'Push', { dayOfWeek: 1 }),
      session('pull', 'Pull', { dayOfWeek: 3 }),
    ];
    const tags = new Map<string, SplitTag>([
      ['legs2', 'legs'],
      ['legs', 'legs'],
      ['push', 'push'],
      ['pull', 'pull'],
    ]);
    expect(programTags(sessions, tags)).toEqual(['push', 'pull', 'legs']);
    expect(programTags([], tags)).toEqual([]);
  });

  it('follows the rotation when sessions have no weekday', () => {
    const sessions = [
      session('b', 'Lower', { dayOfWeek: null, rotationIndex: 1 }),
      session('a', 'Upper', { dayOfWeek: null, rotationIndex: 0 }),
    ];
    const tags = new Map<string, SplitTag>([
      ['a', 'upper'],
      ['b', 'lower'],
    ]);
    expect(programTags(sessions, tags)).toEqual(['upper', 'lower']);
  });
});
