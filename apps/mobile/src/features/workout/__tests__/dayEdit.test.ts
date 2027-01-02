import type { workout } from '@aurafit/core';

import type { ActiveProgram } from '../api';
import { canApplyAlways, dayEditDrafts, dayEditOptions, weekdayChanges } from '../calendar/dayEdit';
import type { SplitTag } from '../split';

// Week of Mon 21/12/2026: Push, Pull, Legs, rest, Upper, Lower, rest (PO example 2-3-4-6-7).
const PLAN: (SplitTag | null)[] = ['push', 'pull', 'legs', null, 'upper', 'lower', null];
const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];

function week(status: (i: number) => workout.CalendarStatus = () => 'upcoming'): workout.CalendarDay[] {
  return dates.map((date, i) => {
    const tag = PLAN[i];
    const session = tag
      ? { id: tag, name: tag, weekNo: 1, dayOfWeek: i + 1, rotationIndex: null, isDeload: false, focus: 'upper' as const }
      : null;
    return {
      date,
      weekNo: 1,
      inProgram: true,
      session,
      baseSession: session,
      lighter: false,
      activities: [],
      override: null,
      recurring: null,
      changed: false,
      marked: false,
      status: tag ? status(i) : 'rest',
      doneWorkoutId: null,
    };
  });
}

const tagOf = (id: string) => id as SplitTag;
const TAGS: SplitTag[] = ['push', 'pull', 'legs', 'upper', 'lower'];

describe('dayEditOptions (L1d)', () => {
  it('trades Legs on Wednesday with the Upper day of the same week', () => {
    const opts = dayEditOptions({ date: '2026-12-23', today: '2026-12-21', week: week(), tags: TAGS, tagOf, rotation: false });
    expect(opts.map((o) => o.pick)).toEqual(['push', 'pull', 'legs', 'upper', 'lower', 'cardio', 'rest']);
    expect(opts.find((o) => o.pick === 'upper')).toEqual({ pick: 'upper', target: '2026-12-25', session: null, disabled: false });
    expect(opts.find((o) => o.pick === 'legs')!.target).toBeNull();
  });

  it('skips trained or past days and disables splits in rotation', () => {
    const done = week((i) => (i === 0 ? 'done' : 'upcoming'));
    const opts = dayEditOptions({ date: '2026-12-23', today: '2026-12-21', week: done, tags: TAGS, tagOf, rotation: false });
    expect(opts.find((o) => o.pick === 'push')).toEqual({ pick: 'push', target: null, session: null, disabled: true });
    const rot = dayEditOptions({ date: '2026-12-23', today: '2026-12-21', week: week(), tags: TAGS, tagOf, rotation: true });
    expect(rot.filter((o) => o.disabled).map((o) => o.pick)).toEqual(['push', 'pull', 'upper', 'lower']);
  });
});

describe('dayEditDrafts', () => {
  it('builds swap, move and rest rows', () => {
    expect(dayEditDrafts({ date: '2026-12-23', pick: 'upper', current: 'legs', target: '2026-12-25' })).toEqual([
      expect.objectContaining({ localDate: '2026-12-23', kind: 'swap', action: 'swap', toDate: '2026-12-25' }),
    ]);
    expect(dayEditDrafts({ date: '2026-12-24', pick: 'upper', current: 'rest', target: '2026-12-25' })).toEqual([
      expect.objectContaining({ localDate: '2026-12-25', kind: 'moved', action: 'move', toDate: '2026-12-24' }),
    ]);
    expect(dayEditDrafts({ date: '2026-12-23', pick: 'rest', current: 'legs', target: null })).toEqual([
      expect.objectContaining({ localDate: '2026-12-23', kind: 'rest', action: 'shift' }),
    ]);
    expect(dayEditDrafts({ date: '2026-12-23', pick: 'legs', current: 'legs', target: null })).toEqual([]);
    expect(dayEditDrafts({ date: '2026-12-23', pick: 'cardio', current: 'legs', target: null })).toEqual([]);
  });
});

describe('every week (Mọi Thứ …)', () => {
  const session = (id: string, weekNo: number, dayOfWeek: number) => ({
    id,
    weekNo,
    dayOfWeek,
    name: id,
    isDeload: false,
    rotationIndex: null,
    exercises: [],
    startTime: null,
    remindBeforeMin: null,
  });
  const program: ActiveProgram = {
    id: 'p',
    split: 'ppl',
    daysPerWeek: 5,
    totalWeeks: 8,
    startedOn: '2026-12-14',
    scheduleMode: 'weekday',
    nextRotationIndex: 0,
    sessions: [session('legs1', 1, 3), session('upper1', 1, 5), session('legs2', 2, 3), session('upper2', 2, 5), session('push2', 2, 1)],
  };

  it('trades the two weekdays from the current program week on', () => {
    // 21/12 is in week 2 of a program started 14/12.
    expect(weekdayChanges(program, '2026-12-23', '2026-12-25', '2026-12-21')).toEqual([
      { id: 'legs2', dayOfWeek: 5 },
      { id: 'upper2', dayOfWeek: 3 },
    ]);
    expect(canApplyAlways(program, 'upper', '2026-12-25')).toBe(true);
    expect(canApplyAlways(program, 'rest', null)).toBe(false);
    expect(canApplyAlways({ ...program, scheduleMode: 'rotation' }, 'upper', '2026-12-25')).toBe(false);
  });
});
