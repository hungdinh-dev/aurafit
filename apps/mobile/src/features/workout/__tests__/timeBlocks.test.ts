import type { workout } from '@aurafit/core';

import type { PlanSession } from '../api';
import { buildTimeBlocks, pastTag, usualStartOf, type PastWorkout, type TimeBlocksInput } from '../calendar/timeBlocks';
import { viewDates, viewStart, shiftAnchor } from '../calendar/timeGrid';

const TZ = 'Asia/Ho_Chi_Minh';

const session = (id: string, name: string, startTime: string | null = null): PlanSession => ({
  id,
  weekNo: 1,
  dayOfWeek: 1,
  name,
  isDeload: false,
  rotationIndex: null,
  exercises: [],
  startTime,
  remindBeforeMin: null,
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

describe('Lịch giờ blocks (WRK-37)', () => {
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
        sessionById: new Map([['s1', session('s1', 'Push', '18:00:00')]]),
        workouts: [past('w1', '2026-12-21', '2026-12-21T12:00:00Z', '2026-12-21T13:00:00Z', 'Push')],
      })
    );
    expect(blocks.map((b) => b.state)).toEqual(['done']);
  });

  it('keeps the set time, else the usual time flagged as estimated, else the top row', () => {
    const byDate = new Map([day('2026-12-21', 'missed', 's1'), day('2026-12-22', 'upcoming', 's2')]);
    const sessionById = new Map([
      ['s1', session('s1', 'Push', '18:00:00')],
      ['s2', session('s2', 'Pull')],
    ]);
    const dates = ['2026-12-21', '2026-12-22'];
    const usual = buildTimeBlocks(input({ dates, byDate, sessionById, usualMin: 1180 }));
    expect(usual.blocks.map((b) => [b.state, b.startMin, b.estimated])).toEqual([
      ['missed', 1080, false],
      ['planned', 1180, true],
    ]);
    const unknown = buildTimeBlocks(input({ dates, byDate, sessionById }));
    expect(unknown.blocks).toHaveLength(1);
    expect(unknown.untimed.get('2026-12-22')?.id).toBe('s2');
  });

  it('puts overlapping blocks side by side and later ones back at full width', () => {
    const { blocks } = buildTimeBlocks(
      input({
        workouts: [
          past('a', '2026-12-21', '2026-12-21T11:00:00Z', '2026-12-21T12:00:00Z'),
          past('b', '2026-12-21', '2026-12-21T14:00:00Z', '2026-12-21T15:00:00Z'),
        ],
        cardio: [{ id: 'c', localDate: '2026-12-21', startedAt: '2026-12-21T11:30:00Z', minutes: 30, activity: 'walk' }],
      })
    );
    expect(blocks.map((b) => [b.key, b.lane, b.lanes])).toEqual([
      ['w-a', 0, 2],
      ['c-c', 1, 2],
      ['w-b', 0, 1],
    ]);
  });

  it('names a free workout by the muscles trained', () => {
    expect(pastTag({ plannedName: 'Pull', exerciseSlugs: [] }, 'ppl')).toBe('pull');
  });

  it('reads the usual start in the local time zone', () => {
    expect(usualStartOf([], TZ)).toBeNull();
    expect(usualStartOf([past('a', '2026-12-21', '2026-12-21T11:00:00Z', null)], TZ)).toBe(1080);
  });
});

describe('Lịch giờ month view (WRK-37)', () => {
  it('covers whole weeks and pages by month', () => {
    const dates = viewDates('2026-12-22', 'month');
    expect(dates[0]).toBe('2026-11-30');
    expect(dates.length % 7).toBe(0);
    expect(dates).toContain('2026-12-31');
    expect(viewStart('2026-12-22', 'month')).toBe('2026-12-01');
    expect(shiftAnchor('2026-12-31', 'month', 1)).toBe('2027-01-01');
  });
});
