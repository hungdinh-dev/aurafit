import {
  becomesLoggedLater,
  copySources,
  exercisesFromSets,
  parseDecimal,
  defaultLogDate,
  defaultStartMin,
  endClock,
  isBeforeCutoff,
  isStaleInProgress,
  oldestLogDate,
  overlapWith,
  pickableDates,
  previousDayFix,
  remapSetTime,
  sessionWindow,
  shiftMinutes,
  spreadSetTimes,
  staleEndTime,
  startAfter,
  validatePastLog,
  windowMinutes,
} from '../pastLog';

const TZ = 'Asia/Ho_Chi_Minh'; // UTC+7, no DST
/** Local wall time in Hồ Chí Minh → UTC instant. */
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, mo - 1, d, h - 7, m));
};

describe('cutoff and default day', () => {
  it('treats 00:00–02:59 as still last night', () => {
    expect(isBeforeCutoff(at('2026-12-13', '00:05'), TZ)).toBe(true);
    expect(isBeforeCutoff(at('2026-12-13', '02:59'), TZ)).toBe(true);
    expect(isBeforeCutoff(at('2026-12-13', '03:00'), TZ)).toBe(false);
    expect(isBeforeCutoff(at('2026-12-13', '21:30'), TZ)).toBe(false);
  });

  it('opens the form on yesterday before 03:00, today after', () => {
    expect(defaultLogDate(at('2026-12-13', '00:05'), TZ)).toBe('2026-12-12');
    expect(defaultLogDate(at('2026-12-13', '03:00'), TZ)).toBe('2026-12-13');
  });

  it('offers today and the 30 days before', () => {
    const days = pickableDates('2026-12-13');
    expect(days).toHaveLength(31);
    expect(days[0]).toBe('2026-12-13');
    expect(days[30]).toBe('2026-11-13');
    expect(oldestLogDate('2026-12-13')).toBe('2026-11-13');
  });
});

describe('start and end', () => {
  it('ends a today session now, rounded down to 15 min; 18:00 for earlier days', () => {
    expect(defaultStartMin('2026-12-13', '2026-12-13', 20 * 60 + 10, 60)).toBe(19 * 60);
    expect(defaultStartMin('2026-12-13', '2026-12-13', 30, 60)).toBe(0);
    expect(defaultStartMin('2026-12-12', '2026-12-13', 30, 60)).toBe(18 * 60);
  });

  it('computes the end clock, rolling into the next day', () => {
    expect(endClock(17 * 60 + 30, 65)).toEqual({ min: 18 * 60 + 35, nextDay: false });
    expect(endClock(23 * 60 + 30, 60)).toEqual({ min: 30, nextDay: true });
  });

  it('builds the UTC window from the local date and time', () => {
    const w = sessionWindow('2026-12-12', 17 * 60 + 30, 65, TZ);
    expect(w.startedAt).toBe('2026-12-12T10:30:00.000Z');
    expect(w.endedAt).toBe('2026-12-12T11:35:00.000Z');
    expect(windowMinutes(w)).toBe(65);
  });
});

describe('validatePastLog', () => {
  const now = at('2026-12-13', '00:05');

  it('accepts yesterday evening', () => {
    expect(validatePastLog({ date: '2026-12-12', startMin: 17 * 60 + 30, durationMin: 65 }, now, TZ)).toBeNull();
  });

  it('rejects a bad duration', () => {
    expect(validatePastLog({ date: '2026-12-12', startMin: 600, durationMin: 0 }, now, TZ)).toBe('duration');
    expect(validatePastLog({ date: '2026-12-12', startMin: 600, durationMin: 301 }, now, TZ)).toBe('duration');
    expect(validatePastLog({ date: '2026-12-12', startMin: 600, durationMin: Number.NaN }, now, TZ)).toBe('duration');
  });

  it('allows 30 days back, not 31', () => {
    expect(validatePastLog({ date: '2026-11-13', startMin: 600, durationMin: 60 }, now, TZ)).toBeNull();
    expect(validatePastLog({ date: '2026-11-12', startMin: 600, durationMin: 60 }, now, TZ)).toBe('too_old');
  });

  it('rejects the future (later day, or ending after now)', () => {
    expect(validatePastLog({ date: '2026-12-14', startMin: 600, durationMin: 60 }, now, TZ)).toBe('future');
    expect(validatePastLog({ date: '2026-12-13', startMin: 0, durationMin: 60 }, now, TZ)).toBe('future');
    // Yesterday 23:30 for 30 min ends at 00:00 – before now.
    expect(validatePastLog({ date: '2026-12-12', startMin: 23 * 60 + 30, durationMin: 30 }, now, TZ)).toBeNull();
    // Yesterday 23:30 for 60 min ends at 00:30 – after now.
    expect(validatePastLog({ date: '2026-12-12', startMin: 23 * 60 + 30, durationMin: 60 }, now, TZ)).toBe('future');
  });
});

describe('set times', () => {
  const w = sessionWindow('2026-12-12', 17 * 60, 60, TZ);

  it('spreads sets inside the session, last one at the end', () => {
    const times = spreadSetTimes(w, 4);
    expect(times).toEqual([
      '2026-12-12T10:15:00.000Z',
      '2026-12-12T10:30:00.000Z',
      '2026-12-12T10:45:00.000Z',
      '2026-12-12T11:00:00.000Z',
    ]);
    expect(spreadSetTimes(w, 0)).toEqual([]);
  });

  it('shifts sets by the start delta when the length stays', () => {
    const from = sessionWindow('2026-12-13', 2, 39, TZ);
    const to = sessionWindow('2026-12-12', 17 * 60 + 30, 39, TZ);
    const set = new Date(Date.parse(from.startedAt) + 10 * 60_000).toISOString();
    expect(remapSetTime(set, from, to)).toBe(new Date(Date.parse(to.startedAt) + 10 * 60_000).toISOString());
    expect(shiftMinutes(from, to)).toBe(-(6 * 60 + 32));
  });

  it('keeps the relative place when the length changes, always inside the new window', () => {
    const from = sessionWindow('2026-12-13', 2, 5, TZ);
    const to = sessionWindow('2026-12-12', 17 * 60 + 30, 65, TZ);
    const mid = new Date(Date.parse(from.startedAt) + 150_000).toISOString(); // half way
    const expected = new Date(Date.parse(to.startedAt) + 32.5 * 60_000).toISOString();
    expect(remapSetTime(mid, from, to)).toBe(expected);
    const late = new Date(Date.parse(from.endedAt) + 60 * 60_000).toISOString();
    expect(remapSetTime(late, from, to)).toBe(to.endedAt);
  });

  it('marks moves over 15 minutes as logged later', () => {
    const from = sessionWindow('2026-12-12', 17 * 60, 60, TZ);
    expect(becomesLoggedLater(from, sessionWindow('2026-12-12', 17 * 60 + 15, 60, TZ))).toBe(false);
    expect(becomesLoggedLater(from, sessionWindow('2026-12-12', 17 * 60 + 16, 60, TZ))).toBe(true);
  });
});

describe('overlap', () => {
  const cycle = { id: 'c', ...sessionWindow('2026-12-12', 17 * 60, 35, TZ) };

  it('finds the longest overlap', () => {
    const w = sessionWindow('2026-12-12', 17 * 60 + 30, 65, TZ);
    expect(overlapWith(w, [cycle])).toEqual({ minutes: 5, session: cycle });
    expect(overlapWith(sessionWindow('2026-12-12', 18 * 60, 30, TZ), [cycle])).toBeNull();
  });

  it('suggests a start right after the other session', () => {
    expect(startAfter(cycle, '2026-12-12', TZ)).toBe(17 * 60 + 35);
  });
});

describe('previous-day fix and stale sessions', () => {
  it('offers the day before only for starts between 00:00 and 02:59', () => {
    expect(previousDayFix(at('2026-12-13', '01:34').toISOString(), TZ)).toBe('2026-12-12');
    expect(previousDayFix(at('2026-12-13', '03:10').toISOString(), TZ)).toBeNull();
  });

  it('flags an in-progress session from an earlier day', () => {
    expect(isStaleInProgress({ status: 'in_progress', localDate: '2026-12-10' }, '2026-12-13')).toBe(true);
    expect(isStaleInProgress({ status: 'in_progress', localDate: '2026-12-13' }, '2026-12-13')).toBe(false);
    expect(isStaleInProgress({ status: 'completed', localDate: '2026-12-10' }, '2026-12-13')).toBe(false);
  });

  it('closes a stale session at its last set, else at its start', () => {
    const start = '2026-12-10T10:00:00.000Z';
    expect(staleEndTime(start, ['2026-12-10T10:20:00.000Z', '2026-12-10T10:45:00.000Z'])).toBe('2026-12-10T10:45:00.000Z');
    expect(staleEndTime(start, [])).toBe(start);
  });

  it('keeps the server start (microseconds) when no set is later, so ended_at >= started_at holds', () => {
    const start = '2026-12-10T16:12:20.772464+00:00';
    expect(staleEndTime(start, [])).toBe(start);
    // A set stamped in the same millisecond is not later than the start.
    expect(staleEndTime(start, ['2026-12-10T16:12:20.772+00:00'])).toBe(start);
    expect(staleEndTime(start, ['not a date'])).toBe(start);
  });
});

describe('copy sources', () => {
  const set = (sessionId: string, slug: string, min: number, loadKg: number | null, reps: number, isWarmup = false) => ({
    exerciseSlug: slug,
    sessionId,
    loadKg,
    reps,
    isWarmup,
    completedAt: new Date(Date.UTC(2026, 11, 10, 10, min)).toISOString(),
  });

  it('groups working sets by exercise in training order', () => {
    const ex = exercisesFromSets([
      set('a', 'bench', 5, 60, 10),
      set('a', 'ohp', 20, 30, 8),
      set('a', 'bench', 1, 40, 10, true),
      set('a', 'bench', 10, 62.5, 8),
      set('a', 'ohp', 25, 30, 0),
    ]);
    expect(ex).toEqual([
      { slug: 'bench', sets: [{ loadKg: 60, reps: 10 }, { loadKg: 62.5, reps: 8 }] },
      { slug: 'ohp', sets: [{ loadKg: 30, reps: 8 }] },
    ]);
  });

  it('puts the same planned session first, then newest; skips empty and unfinished sessions', () => {
    const sessions = [
      { id: 'old-push', localDate: '2026-12-08', status: 'completed', plannedSessionId: 'push' },
      { id: 'legs', localDate: '2026-12-11', status: 'completed', plannedSessionId: 'legs' },
      { id: 'empty', localDate: '2026-12-12', status: 'completed', plannedSessionId: null },
      { id: 'open', localDate: '2026-12-12', status: 'in_progress', plannedSessionId: 'push' },
      { id: 'push', localDate: '2026-12-10', status: 'completed', plannedSessionId: 'push' },
    ];
    const sets = [
      set('old-push', 'bench', 1, 55, 10),
      set('legs', 'squat', 1, 80, 5),
      set('open', 'bench', 1, 60, 10),
      set('push', 'bench', 1, 60, 10),
      set('push', 'bench', 2, 60, 9),
    ];
    const out = copySources(sessions, sets, 'push');
    expect(out.map((s) => s.id)).toEqual(['push', 'old-push', 'legs']);
    expect(out[0]!.setCount).toBe(2);
    expect(copySources(sessions, sets, null, 2).map((s) => s.id)).toEqual(['legs', 'push']);
  });

  it('parses comma or dot decimals', () => {
    expect(parseDecimal('62,5')).toBe(62.5);
    expect(parseDecimal(' 40 ')).toBe(40);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('-5')).toBeNull();
  });
});
