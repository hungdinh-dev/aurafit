import {
  becomesLoggedLater,
  copySources,
  countOutside,
  exercisesFromSets,
  parseDecimal,
  defaultLogDate,
  defaultStartMin,
  endClock,
  isBeforeCutoff,
  isStaleInProgress,
  minuteChoices,
  moveSetTimes,
  oldestLogDate,
  onSessionDay,
  overlapWith,
  pickableDates,
  previousDayFix,
  remapSetTime,
  sessionWindow,
  shiftMinutes,
  spreadSetTimes,
  startAfter,
  validatePastLog,
  validateWheels,
  wheelMinutes,
  wheelsOf,
  windowMinutes,
  windowOfWheels,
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

describe('correcting the times of a session (WRK-26, WRK-46)', () => {
  const win = (from: string, to: string, date = '2026-12-29') => ({ startedAt: at(date, from).toISOString(), endedAt: at(date, to).toISOString() });
  const iso = (hhmm: string) => at('2026-12-29', hhmm).toISOString();
  const ran = win('18:40', '22:32');

  it('leaves sets inside the new window alone and moves the others to its nearest end, in order', () => {
    const sets = ['18:45', '19:54', '22:31', '22:32'].map(iso);
    const moved = moveSetTimes(sets, ran, win('18:50', '20:30'));
    expect(moved).toEqual([iso('18:50'), iso('19:54'), new Date(Date.parse(iso('20:30')) - 1).toISOString(), iso('20:30')]);
    expect(countOutside(sets, win('18:50', '20:30'))).toBe(3);
    expect(countOutside(moved, win('18:50', '20:30'))).toBe(0);
  });

  it('answers in the order asked and changes nothing when every set fits', () => {
    const sets = ['22:32', '18:45'].map(iso);
    expect(moveSetTimes(sets, ran, win('18:40', '20:30'))).toEqual([iso('20:30'), iso('18:45')]);
    expect(moveSetTimes(sets, ran, ran)).toEqual(sets);
    expect(moveSetTimes([], ran, ran)).toEqual([]);
  });

  it('moves the whole session when it goes to another day', () => {
    const to = win('18:40', '22:32', '2026-12-28');
    expect(moveSetTimes([iso('19:40')], ran, to)).toEqual([at('2026-12-28', '19:40').toISOString()]);
  });

  it('reads the wheels and keeps the seconds of an end nobody touched', () => {
    const base = { startedAt: '2026-12-29T11:39:52.906Z', endedAt: '2026-12-29T15:32:17.514Z' };
    const wheels = wheelsOf(base, TZ);
    expect(wheels).toEqual({ date: '2026-12-29', startMin: 18 * 60 + 39, endMin: 22 * 60 + 32 });
    expect(windowOfWheels(wheels, base, TZ)).toEqual(base);
    expect(windowOfWheels({ ...wheels, endMin: 20 * 60 + 30 }, base, TZ)).toEqual({ startedAt: base.startedAt, endedAt: iso('20:30') });
    expect(windowOfWheels({ ...wheels, date: '2026-12-28' }, base, TZ).endedAt).toBe(at('2026-12-28', '22:32').toISOString());
  });

  it('reads an end before the start as the next day', () => {
    const t = { date: '2026-12-28', startMin: 23 * 60 + 10, endMin: 40 };
    expect(wheelMinutes(t)).toEqual({ duration: 90, nextDay: true });
    const w = windowOfWheels(t, ran, TZ);
    expect(w).toEqual({ startedAt: at('2026-12-28', '23:10').toISOString(), endedAt: at('2026-12-29', '00:40').toISOString() });
    expect(wheelsOf(w, TZ)).toEqual(t);
  });

  it('moves a whole session only once when saving is tried again', () => {
    const from = win('18:39', '20:30');
    const to = win('06:00', '07:51');
    const sets = ['18:45', '19:20', '20:25'].map((clock) => at('2026-12-29', clock).toISOString());
    const once = moveSetTimes(sets, from, to);
    expect(once).not.toEqual(sets);
    expect(moveSetTimes(once, from, to)).toEqual(once);
  });

  it('finds the day of a time corrected across midnight', () => {
    const night = { startedAt: at('2026-12-28', '23:50').toISOString(), endedAt: at('2026-12-29', '00:40').toISOString() };
    const day = (startMin: number, endMin: number, w: typeof night) => onSessionDay({ ...wheelsOf(w, TZ), startMin, endMin }, w, TZ).date;
    expect(day(5, 40, night)).toBe('2026-12-29');
    expect(day(23 * 60 + 40, 40, night)).toBe('2026-12-28');
    expect(day(23 * 60, 23 * 60 + 55, night)).toBe('2026-12-28');
    const early = win('00:10', '01:00');
    expect(day(23 * 60 + 55, 60, early)).toBe('2026-12-28');
    expect(day(20, 50, early)).toBe('2026-12-29');
    // Times that do not touch the session at all stay on its day.
    expect(day(6 * 60, 8 * 60, ran)).toBe('2026-12-29');
  });

  it('says why wheel times cannot be saved', () => {
    const now = at('2026-12-29', '22:32');
    const check = (startMin: number, endMin: number, date = '2026-12-29') => validateWheels({ date, startMin, endMin }, now, TZ);
    expect(check(18 * 60, 20 * 60)).toBeNull();
    expect(check(20 * 60, 18 * 60)).toBe('order');
    expect(check(18 * 60, 18 * 60)).toBe('order');
    expect(check(12 * 60, 18 * 60)).toBe('duration');
    expect(check(21 * 60, 23 * 60)).toBe('future');
    expect(check(18 * 60, 20 * 60, '2026-11-20')).toBe('too_old');
    expect(check(23 * 60, 30, '2026-12-28')).toBeNull();
  });

  it('offers every fifth minute and the odd one of the session', () => {
    expect(minuteChoices(30)).toHaveLength(12);
    expect(minuteChoices(39).slice(7, 10)).toEqual([35, 39, 40]);
    expect(minuteChoices(39, 40)).toEqual(minuteChoices(39));
  });
});
