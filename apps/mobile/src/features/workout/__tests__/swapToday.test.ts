import type { workout } from '@aurafit/core';

import {
  changedDates,
  defaultTarget,
  effectiveMode,
  recoveryTag,
  swapDrafts,
  swapModes,
  swapTargets,
  type SwapTarget,
} from '../calendar/swapToday';
import { nextFreeDay } from '../calendar/placeSession';

// Week of Mon 21/12/2026: Push, Pull, Legs, rest, Upper, Lower, rest (board T1f).
const PLAN: (string | null)[] = ['push', 'pull', 'legs', null, 'upper', 'lower', null];
const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
const TODAY = '2026-12-21';

function week(edit: (d: workout.CalendarDay, i: number) => workout.CalendarDay = (d) => d): workout.CalendarDay[] {
  return dates.map((date, i) => {
    const tag = PLAN[i];
    const session = tag
      ? { id: tag, name: tag, weekNo: 1, dayOfWeek: i + 1, rotationIndex: null, isDeload: false, focus: 'upper' as const }
      : null;
    return edit(
      {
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
        status: tag ? (date === TODAY ? 'today' : 'upcoming') : 'rest',
        doneWorkoutId: null,
      },
      i
    );
  });
}

const target = (targets: SwapTarget[], key: string) => targets.find((t) => t.key === key)!;

describe('swapTargets (T1f)', () => {
  it('lists the other sessions still ahead this week, then cardio and rest', () => {
    const list = swapTargets({ today: TODAY, week: week(), rotation: false });
    expect(list.map((t) => t.key)).toEqual([
      'session:2026-12-22',
      'session:2026-12-23',
      'session:2026-12-25',
      'session:2026-12-26',
      'cardio',
      'rest',
    ]);
    expect(list.every((t) => !t.disabled)).toBe(true);
  });

  it('leaves out past, done and missed days', () => {
    const w = week((d, i) => (i === 1 ? { ...d, status: 'done', doneWorkoutId: 'w1' } : i === 2 ? { ...d, status: 'missed' } : d));
    const list = swapTargets({ today: '2026-12-21', week: w, rotation: false });
    expect(list.map((t) => t.key)).toEqual(['session:2026-12-25', 'session:2026-12-26', 'cardio', 'rest']);
    const later = swapTargets({ today: '2026-12-25', week: week(), rotation: false });
    expect(later.map((t) => t.key)).toEqual(['session:2026-12-26', 'cardio', 'rest']);
  });

  it('disables sessions in rotation programs', () => {
    const list = swapTargets({ today: TODAY, week: week(), rotation: true });
    expect(list.filter((t) => t.pick === 'session').every((t) => t.disabled)).toBe(true);
    expect(target(list, 'cardio').disabled).toBe(false);
    expect(defaultTarget(list, true)?.key).toBe('cardio');
  });

  it('defaults to the first session', () => {
    const list = swapTargets({ today: TODAY, week: week(), rotation: false });
    expect(defaultTarget(list, true)?.key).toBe('session:2026-12-22');
    expect(defaultTarget(list, false)?.key).toBe('session:2026-12-22');
  });
});

describe('sessions taken from the program (WRK-36)', () => {
  const s = (id: string, name: string, weekNo: number, dayOfWeek: number, rotationIndex: number | null): workout.CalendarSession => ({
    id, name, weekNo, dayOfWeek, rotationIndex, isDeload: false, focus: 'upper',
  });
  const own = (weekNo: number) =>
    ['Push', 'Pull', 'Legs', 'Upper', 'Lower'].map((n, i) => s(`${n}${weekNo}`, n, weekNo, [1, 2, 3, 5, 6][i]!, i));
  const SATURDAY = '2026-12-26';
  const keys = (sessions: workout.CalendarSession[], weekNo: number, rotation = false) =>
    swapTargets({ today: SATURDAY, week: week(), rotation, program: { sessions, weekNo } }).map((t) => t.key);

  it('on the last session of the week every other session can still be picked', () => {
    expect(keys([...own(1), ...own(2)], 1)).toEqual(['program:Push1', 'program:Pull1', 'program:Legs1', 'program:Upper1', 'cardio', 'rest']);
  });

  it('a first week of the previous program is left out: the exercises set by the user count', () => {
    const lead = [s('old-lower', 'Lower', 1, 6, null), s('old-upper', 'Upper', 1, 5, null)];
    expect(keys([...lead, ...own(2), ...own(3)], 1)).toEqual(['program:Push2', 'program:Pull2', 'program:Legs2', 'program:Upper2', 'cardio', 'rest']);
  });

  it('takes the nearest copy, and lists no session twice', () => {
    expect(keys([...own(1), ...own(2).slice(0, 1), ...own(3)], 2)).toContain('program:Upper3');
    const monday = swapTargets({ today: TODAY, week: week(), rotation: false, program: { sessions: own(1), weekNo: 1 } });
    expect(monday.filter((t) => t.date === null && t.pick === 'session')).toEqual([]);
  });

  it('rotation programs keep the sessions of the week only', () => {
    expect(keys(own(1), 1, true)).toEqual(['cardio', 'rest']);
  });

  it('is trained in place of today’s session, or added on a rest day', () => {
    const upper = swapTargets({ today: SATURDAY, week: week(), rotation: false, program: { sessions: own(2), weekNo: 1 } }).find(
      (t) => t.key === 'program:Upper2'
    )!;
    expect(swapModes({ hasSession: true, pick: 'session', freeDay: null, offWeek: true }).map((m) => m.mode)).toEqual(['instead']);
    expect(swapModes({ hasSession: true, pick: 'session', freeDay: '2026-12-27', offWeek: true }).map((m) => m.mode)).toEqual(['later', 'instead']);
    const row = expect.objectContaining({ localDate: SATURDAY, kind: 'swap', action: 'instead', toDate: null, replacementSessionId: 'Upper2' });
    expect(swapDrafts({ today: SATURDAY, week: week(), hasSession: true, target: upper, mode: 'instead', freeDay: null })).toEqual([row]);
    expect(swapDrafts({ today: SATURDAY, week: week(), hasSession: false, target: upper, mode: null, freeDay: null })).toEqual([row]);
  });
});

describe('nextFreeDay', () => {
  it('is the first empty rest day after today', () => {
    expect(nextFreeDay(week(), TODAY)).toBe('2026-12-24');
  });

  it('skips a rest day with a sport, and is null when none is left', () => {
    const sport: workout.DayActivity = { sport: 'football', minutes: 90, intensity: 'moderate', source: 'recurring', recurringId: 'r' };
    const w = week((d, i) => (i === 3 ? { ...d, activities: [sport] } : d));
    expect(nextFreeDay(w, TODAY)).toBe('2026-12-27');
    expect(nextFreeDay(week(), '2026-12-27')).toBeNull();
  });
});

describe('swapModes / effectiveMode', () => {
  it('offers swap and instead for a session, move and drop for rest, nothing on a rest day or for cardio', () => {
    expect(swapModes({ hasSession: true, pick: 'session', freeDay: null }).map((m) => m.mode)).toEqual(['swap', 'instead']);
    expect(swapModes({ hasSession: true, pick: 'rest', freeDay: '2026-12-24' })).toEqual([
      { mode: 'move', disabled: false },
      { mode: 'drop', disabled: false },
    ]);
    expect(swapModes({ hasSession: true, pick: 'cardio', freeDay: null })).toEqual([]);
    expect(swapModes({ hasSession: false, pick: 'session', freeDay: null })).toEqual([]);
  });

  it('falls back to drop when no rest day is free', () => {
    const modes = swapModes({ hasSession: true, pick: 'rest', freeDay: null });
    expect(modes[0]).toEqual({ mode: 'move', disabled: true });
    expect(effectiveMode(modes, 'move')).toBe('drop');
    expect(effectiveMode(modes, null)).toBe('drop');
  });

  it('keeps the chosen mode when offered, else takes the first', () => {
    const modes = swapModes({ hasSession: true, pick: 'session', freeDay: null });
    expect(effectiveMode(modes, 'instead')).toBe('instead');
    expect(effectiveMode(modes, 'drop')).toBe('swap');
    expect(effectiveMode([], 'swap')).toBeNull();
  });
});

describe('swapDrafts', () => {
  const list = swapTargets({ today: TODAY, week: week(), rotation: false });
  const pull = target(list, 'session:2026-12-22');
  const base = { today: TODAY, week: week(), hasSession: true, freeDay: '2026-12-24' };

  it('swap: Push and Pull trade days', () => {
    expect(swapDrafts({ ...base, target: pull, mode: 'swap' })).toEqual([
      expect.objectContaining({ localDate: TODAY, kind: 'swap', action: 'swap', toDate: '2026-12-22', replacementSessionId: null }),
    ]);
  });

  it('instead: Pull today in place of Push, Pull keeps its day', () => {
    expect(swapDrafts({ ...base, target: pull, mode: 'instead' })).toEqual([
      expect.objectContaining({ localDate: TODAY, kind: 'swap', action: 'instead', toDate: null, replacementSessionId: 'pull' }),
    ]);
  });

  it('rest: move Push to the free day, or skip it this week', () => {
    const rest = target(list, 'rest');
    expect(swapDrafts({ ...base, target: rest, mode: 'move' })).toEqual([
      expect.objectContaining({ localDate: TODAY, kind: 'moved', action: 'move', toDate: '2026-12-24' }),
    ]);
    expect(swapDrafts({ ...base, target: rest, mode: 'drop' })).toEqual([
      expect.objectContaining({ localDate: TODAY, kind: 'skipped', action: 'replace', toDate: null }),
    ]);
    expect(swapDrafts({ ...base, freeDay: null, target: rest, mode: 'move' })).toEqual([]);
  });

  it('a rest day today: the picked session moves here', () => {
    expect(swapDrafts({ ...base, hasSession: false, target: pull, mode: null })).toEqual([
      expect.objectContaining({ localDate: '2026-12-22', kind: 'moved', action: 'move', toDate: TODAY }),
    ]);
    expect(swapDrafts({ ...base, hasSession: false, target: target(list, 'rest'), mode: null })).toEqual([]);
  });

  it('cardio and disabled targets save nothing', () => {
    expect(swapDrafts({ ...base, target: target(list, 'cardio'), mode: null })).toEqual([]);
    expect(swapDrafts({ ...base, target: { ...pull, disabled: true }, mode: 'swap' })).toEqual([]);
  });
});

describe('changedDates', () => {
  it('rings the days whose session differs', () => {
    const before = week();
    const after = week((d, i) => (i === 0 ? { ...d, session: before[1]!.session } : i === 1 ? { ...d, session: before[0]!.session } : d));
    expect([...changedDates(before, after)]).toEqual(['2026-12-21', '2026-12-22']);
    expect(changedDates(before, week()).size).toBe(0);
  });
});

describe('recoveryTag', () => {
  const rec = (pct: number, band: workout.RecoveryBand) => ({ recoveryPct: pct, band });
  const recovery = {
    hamstrings: rec(70.4, 'light'),
    quads: rec(95, 'ready'),
    chest: rec(100, 'ready'),
  } as unknown as Record<workout.MuscleCode, { recoveryPct: number; band: workout.RecoveryBand }>;

  it('names the least recovered muscle when it is not ready', () => {
    expect(recoveryTag(['quads', 'hamstrings'], recovery)).toEqual({ ready: false, muscle: 'hamstrings', pct: 70 });
  });

  it('is ready when every muscle is ready, or none is known', () => {
    expect(recoveryTag(['quads', 'chest'], recovery)).toEqual({ ready: true });
    expect(recoveryTag([], recovery)).toEqual({ ready: true });
  });
});
