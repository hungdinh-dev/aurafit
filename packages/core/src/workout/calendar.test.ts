import {
  addMonths,
  freeDaysAfter,
  monthGrid,
  nextOtherSessionDates,
  programEnd,
  programWeekOf,
  recurringOn,
  resolveCalendar,
  summarizeMonth,
  type CalendarInput,
  type CalendarOverride,
  type CalendarProgram,
  type CalendarSession,
  type RecurringActivity,
} from './calendar';

// Upper / lower, Mon (1) Tue (2) Thu (4) Fri (5), 2 weeks from Monday 2026-11-23.
const session = (week: number, dow: number, name: string, rot: number): CalendarSession => ({
  id: `w${week}-${dow}`,
  name,
  weekNo: week,
  dayOfWeek: dow,
  rotationIndex: rot,
  isDeload: week === 2,
  focus: name === 'Upper' ? 'upper' : 'lower',
});
const SESSIONS = [1, 2].flatMap((w) => [
  session(w, 1, 'Upper', 0),
  session(w, 2, 'Lower', 1),
  session(w, 4, 'Upper', 0),
  session(w, 5, 'Lower', 1),
]);
const PROGRAM: CalendarProgram = {
  startedOn: '2026-11-23',
  totalWeeks: 2,
  scheduleMode: 'weekday',
  daysPerWeek: 4,
  nextRotationIndex: 0,
  sessions: SESSIONS,
};

const ov = (localDate: string, action: CalendarOverride['action'], extra: Partial<CalendarOverride> = {}): CalendarOverride => ({
  id: `o-${localDate}`,
  localDate,
  kind: 'sport',
  action,
  toDate: null,
  sport: 'football',
  minutes: 90,
  intensity: 'hard',
  batchId: null,
  note: null,
  replacementSessionId: null,
  ...extra,
});

const base = (patch: Partial<CalendarInput> = {}): CalendarInput => ({
  program: PROGRAM,
  from: '2026-11-23',
  to: '2026-12-13',
  today: '2026-11-25',
  done: [],
  overrides: [],
  recurring: [],
  ...patch,
});

const names = (input: CalendarInput) =>
  Object.fromEntries(resolveCalendar(input).map((d) => [d.date, d.session ? `${d.session.name}${d.session.weekNo}` : '-']));

describe('program dates', () => {
  it('weeks count from started_on', () => {
    expect(programEnd(PROGRAM)).toBe('2026-12-06');
    expect(programWeekOf(PROGRAM, '2026-11-22')).toBeNull();
    expect(programWeekOf(PROGRAM, '2026-11-29')).toBe(1);
    expect(programWeekOf(PROGRAM, '2026-11-30')).toBe(2);
    expect(programWeekOf(PROGRAM, '2026-12-07')).toBeNull();
  });
});

describe('resolveCalendar – plan only', () => {
  it('puts each session on its weekday and sets statuses', () => {
    const days = resolveCalendar(base({ done: [{ id: 'ws1', localDate: '2026-11-23', plannedSessionId: 'w1-1' }] }));
    const by = Object.fromEntries(days.map((d) => [d.date, d]));
    expect(by['2026-11-23']!.status).toBe('done');
    expect(by['2026-11-23']!.doneWorkoutId).toBe('ws1');
    expect(by['2026-11-24']!.status).toBe('missed');
    expect(by['2026-11-25']!.status).toBe('today');
    expect(by['2026-11-26']!.session?.id).toBe('w1-4');
    expect(by['2026-11-26']!.status).toBe('upcoming');
    expect(by['2026-11-28']!.status).toBe('rest');
    expect(by['2026-12-01']!.session?.isDeload).toBe(true);
    expect(by['2026-12-08']!.status).toBe('none');
    expect(by['2026-12-08']!.inProgram).toBe(false);
    expect(days.every((d) => !d.changed)).toBe(true);
  });

  it('a day with several workouts opens the one with the most sets, whatever the order', () => {
    const empty = { id: 'empty', localDate: '2026-11-24', plannedSessionId: 'w1-2', sets: 0 };
    const real = { id: 'real', localDate: '2026-11-24', plannedSessionId: 'w1-2', sets: 21 };
    for (const done of [[empty, real], [real, empty]]) {
      const days = resolveCalendar(base({ done }));
      expect(days.find((d) => d.date === '2026-11-24')!.doneWorkoutId).toBe('real');
    }
    const { sets: _sets, ...unknown } = empty;
    expect(resolveCalendar(base({ done: [unknown] })).find((d) => d.date === '2026-11-24')!.doneWorkoutId).toBe('empty');
  });

  it('without a program only shows done days', () => {
    const days = resolveCalendar(base({ program: null, done: [{ id: 'x', localDate: '2026-11-24', plannedSessionId: null }] }));
    expect(days.find((d) => d.date === '2026-11-24')!.status).toBe('done');
    expect(days.find((d) => d.date === '2026-11-26')!.status).toBe('none');
  });

  it('without a program today is no rest day; a fixed sport still makes it today', () => {
    const status = (input: Partial<Parameters<typeof base>[0]>) =>
      resolveCalendar(base({ program: null, done: [], ...input })).find((d) => d.date === '2026-11-25')!.status;
    expect(status({})).toBe('none');
    // 2026-11-25 is a Wednesday (ISO 3).
    const badminton = { id: 'r', weekday: 3, sport: 'badminton', minutes: 60, intensity: 'moderate', action: 'keep', startsOn: '2026-11-01', endsOn: null } as const;
    expect(status({ recurring: [badminton] })).toBe('today');
  });
});

describe('resolveCalendar – changes', () => {
  it('replace drops the session, the rest stays put', () => {
    const n = names(base({ overrides: [ov('2026-11-27', 'replace')] }));
    expect(n['2026-11-27']).toBe('-');
    expect(n['2026-11-30']).toBe('Upper2');
    const day = resolveCalendar(base({ overrides: [ov('2026-11-27', 'replace')] })).find((d) => d.date === '2026-11-27')!;
    expect(day.changed).toBe(true);
    expect(day.marked).toBe(true);
    expect(day.baseSession?.id).toBe('w1-5');
    expect(day.activities).toEqual([{ sport: 'football', minutes: 90, intensity: 'hard', source: 'override', recurringId: null }]);
    expect(day.status).toBe('rest');
  });

  it('shift pushes this and every later session one slot, past the end', () => {
    const n = names(base({ overrides: [ov('2026-11-27', 'shift')] }));
    expect(n['2026-11-27']).toBe('-');
    expect(n['2026-11-30']).toBe('Lower1');
    expect(n['2026-12-01']).toBe('Upper2');
    expect(n['2026-12-04']).toBe('Upper2');
    // The last session lands on the first slot after the end (Monday).
    expect(n['2026-12-07']).toBe('Lower2');
    const days = resolveCalendar(base({ overrides: [ov('2026-11-27', 'shift')] }));
    expect(days.find((d) => d.date === '2026-11-30')!.changed).toBe(true);
    expect(days.find((d) => d.date === '2026-11-30')!.marked).toBe(false);
  });

  it('move pins the session on a free day', () => {
    const n = names(base({ overrides: [ov('2026-11-26', 'move', { kind: 'moved', toDate: '2026-11-28', sport: null })] }));
    expect(n['2026-11-26']).toBe('-');
    expect(n['2026-11-28']).toBe('Upper1');
    expect(n['2026-11-27']).toBe('Lower1');
    const day = resolveCalendar(base({ overrides: [ov('2026-11-26', 'move', { toDate: '2026-11-28' })] })).find(
      (d) => d.date === '2026-11-28'
    )!;
    expect(day.marked).toBe(true);
  });

  it('move onto a training day pushes that day’s session on', () => {
    const n = names(base({ overrides: [ov('2026-11-26', 'move', { toDate: '2026-11-27' })] }));
    expect(n['2026-11-27']).toBe('Upper1');
    expect(n['2026-11-30']).toBe('Lower1');
  });

  it('swap trades two sessions', () => {
    const n = names(base({ overrides: [ov('2026-11-26', 'swap', { kind: 'swap', toDate: '2026-11-27', sport: null })] }));
    expect(n['2026-11-26']).toBe('Lower1');
    expect(n['2026-11-27']).toBe('Upper1');
  });

  it('lighter and keep leave the session in place', () => {
    const days = resolveCalendar(base({ overrides: [ov('2026-11-26', 'lighter'), ov('2026-11-27', 'keep')] }));
    const d26 = days.find((d) => d.date === '2026-11-26')!;
    expect(d26.session?.id).toBe('w1-4');
    expect(d26.lighter).toBe(true);
    expect(d26.changed).toBe(true);
    expect(days.find((d) => d.date === '2026-11-27')!.session?.id).toBe('w1-5');
  });

  it('undo = without the override, the plan is back', () => {
    expect(names(base())).toEqual(names(base({ overrides: [] })));
  });
});

describe('resolveCalendar – instead (WRK-36, skip it this week)', () => {
  // Thursday 2026-11-26 plans Upper (w1-4); the user does Lower instead.
  const instead = (date: string, replacementSessionId: string | null, extra: Partial<CalendarOverride> = {}) =>
    ov(date, 'instead', { kind: 'swap', sport: null, minutes: null, intensity: null, replacementSessionId, ...extra });

  it('does a copy of the other session and drops the planned one this week', () => {
    const input = base({ overrides: [instead('2026-11-26', 'w1-5')] });
    const n = names(input);
    expect(n['2026-11-26']).toBe('Lower1');
    // Lower keeps its own day, Upper is not pushed on: the rest of the plan is unchanged.
    expect(n['2026-11-27']).toBe('Lower1');
    expect(n['2026-11-30']).toBe('Upper2');
    expect(n['2026-12-01']).toBe('Lower2');
    expect(n['2026-12-07']).toBe('-');
    const day = resolveCalendar(input).find((d) => d.date === '2026-11-26')!;
    expect(day.session?.id).toBe('w1-5');
    expect(day.baseSession?.id).toBe('w1-4');
    expect(day.changed).toBe(true);
    expect(day.marked).toBe(true);
    expect(day.status).toBe('upcoming');
    expect(resolveCalendar(input).find((d) => d.date === '2026-11-27')!.marked).toBe(false);
  });

  it('takes the replacement from the week of the date (deload copy in week 2)', () => {
    const days = resolveCalendar(base({ overrides: [instead('2026-12-03', 'w1-5')] }));
    const d = days.find((x) => x.date === '2026-12-03')!;
    expect(d.session?.id).toBe('w2-5');
    expect(d.session?.isDeload).toBe(true);
  });

  it('keeps the picked session when the first week still follows the previous program (WRK-40)', () => {
    const lead = { ...PROGRAM, sessions: PROGRAM.sessions.map((s) => (s.weekNo === 1 ? { ...s, rotationIndex: null } : { ...s, rotationIndex: 0 })) };
    const days = resolveCalendar(base({ program: lead, overrides: [instead('2026-11-26', 'w2-5')] }));
    expect(days.find((x) => x.date === '2026-11-26')!.session?.id).toBe('w2-5');
  });

  it('works on a rest day too: the copy is added, nothing else moves', () => {
    const n = names(base({ overrides: [instead('2026-11-28', 'w1-1')] }));
    expect(n['2026-11-28']).toBe('Upper1');
    expect(n['2026-11-26']).toBe('Upper1');
    expect(n['2026-11-27']).toBe('Lower1');
  });

  it('keeps the plan when the replacement is missing or unknown', () => {
    for (const id of [null, 'gone']) {
      const days = resolveCalendar(base({ overrides: [instead('2026-11-26', id)] }));
      const d = days.find((x) => x.date === '2026-11-26')!;
      expect(d.session?.id).toBe('w1-4');
      expect(d.marked).toBe(true);
    }
  });

  it('composes with a shift earlier in the week', () => {
    // Tue shifted: Lower1 → Thu, Upper1 → Fri, Lower1(Fri) → Mon … then Thu does Upper instead.
    const n = names(base({ overrides: [ov('2026-11-24', 'shift'), instead('2026-11-26', 'w1-1')] }));
    expect(n['2026-11-24']).toBe('-');
    expect(n['2026-11-26']).toBe('Upper1');
    // The Lower that had flowed onto Thursday is the one dropped; Friday keeps the flowed Upper.
    expect(n['2026-11-27']).toBe('Upper1');
    expect(n['2026-11-30']).toBe('Lower1');
  });

  it('replaces a session that had been moved onto the date', () => {
    const n = names(
      base({ overrides: [ov('2026-11-24', 'move', { toDate: '2026-11-25' }), instead('2026-11-25', 'w1-1')] })
    );
    expect(n['2026-11-24']).toBe('-');
    expect(n['2026-11-25']).toBe('Upper1');
    expect(n['2026-11-26']).toBe('Upper1');
  });

  it('a later swap does not touch the date done instead', () => {
    const n = names(
      base({
        overrides: [instead('2026-11-26', 'w1-5'), ov('2026-11-30', 'swap', { kind: 'swap', toDate: '2026-12-01', sport: null })],
      })
    );
    expect(n['2026-11-26']).toBe('Lower1');
    expect(n['2026-11-30']).toBe('Lower2');
    expect(n['2026-12-01']).toBe('Upper2');
  });

  it('rotation: today does the other session, the A/B order after it stays', () => {
    const rotation: CalendarProgram = { ...PROGRAM, scheduleMode: 'rotation', daysPerWeek: 3, nextRotationIndex: 1 };
    const n = names(base({ program: rotation, rotationTodayDue: true, overrides: [instead('2026-11-25', 'w1-1')] }));
    // Planned B today; A instead. Fri → A, Mon (week 2) → B as before.
    expect(n['2026-11-25']).toBe('Upper1');
    expect(n['2026-11-27']).toBe('Upper1');
    expect(n['2026-11-30']).toBe('Lower2');
  });
});

describe('recurring sports', () => {
  const thursdayFootball: RecurringActivity = {
    id: 'r1',
    weekday: 4,
    sport: 'football',
    minutes: 90,
    intensity: 'hard',
    action: 'replace',
    startsOn: '2026-11-25',
    endsOn: null,
  };

  it('applies on its weekday from its start', () => {
    expect(recurringOn([thursdayFootball], '2026-11-26')?.id).toBe('r1');
    expect(recurringOn([thursdayFootball], '2026-11-19')).toBeNull();
    expect(recurringOn([{ ...thursdayFootball, endsOn: '2026-11-30' }], '2026-12-03')).toBeNull();
  });

  it('handles every Thursday session and shows the sport', () => {
    const days = resolveCalendar(base({ recurring: [thursdayFootball] }));
    for (const date of ['2026-11-26', '2026-12-03']) {
      const d = days.find((x) => x.date === date)!;
      expect(d.session).toBeNull();
      expect(d.recurring?.id).toBe('r1');
      expect(d.activities[0]).toMatchObject({ sport: 'football', source: 'recurring', recurringId: 'r1' });
    }
  });

  it('an own override on that date wins', () => {
    const days = resolveCalendar(
      base({ recurring: [thursdayFootball], overrides: [ov('2026-11-26', 'keep', { kind: 'rest', sport: null })] })
    );
    const d = days.find((x) => x.date === '2026-11-26')!;
    expect(d.session?.id).toBe('w1-4');
    expect(d.recurring).toBeNull();
    expect(d.activities).toEqual([]);
  });

  it('keep only shows the sport', () => {
    const days = resolveCalendar(base({ recurring: [{ ...thursdayFootball, action: 'keep' }] }));
    const d = days.find((x) => x.date === '2026-11-26')!;
    expect(d.session?.id).toBe('w1-4');
    expect(d.activities).toHaveLength(1);
    expect(d.changed).toBe(false);
  });
});

describe('rotation mode', () => {
  const rotation: CalendarProgram = { ...PROGRAM, scheduleMode: 'rotation', daysPerWeek: 3, nextRotationIndex: 1 };

  it('projects the A/B order on the default weekdays from today', () => {
    const n = names(base({ program: rotation, today: '2026-11-25', rotationTodayDue: true }));
    // Today (Wed) due → B, then Fri → A, Mon (week 2) → B.
    expect(n['2026-11-25']).toBe('Lower1');
    expect(n['2026-11-27']).toBe('Upper1');
    expect(n['2026-11-30']).toBe('Lower2');
    expect(n['2026-11-24']).toBe('-');
  });

  it('shift today moves B to the next slot', () => {
    const n = names(base({ program: rotation, rotationTodayDue: true, overrides: [ov('2026-11-25', 'shift')] }));
    expect(n['2026-11-25']).toBe('-');
    expect(n['2026-11-27']).toBe('Lower1');
  });
});

describe('month helpers', () => {
  it('builds a Monday-first grid', () => {
    const grid = monthGrid('2026-12-15');
    expect(grid[0]).toBe('2026-11-30');
    expect(grid[grid.length - 1]).toBe('2027-01-03');
    expect(grid.length % 7).toBe(0);
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-01');
  });

  it('summarises a month', () => {
    const days = resolveCalendar(
      base({
        from: '2026-11-30',
        to: '2026-12-31',
        today: '2026-12-03',
        done: [{ id: 'a', localDate: '2026-11-30', plannedSessionId: 'w2-1' }],
        overrides: [ov('2026-12-04', 'replace')],
      })
    );
    expect(summarizeMonth(days, '2026-12-01')).toEqual({ done: 0, total: 2, sport: 1, missed: 1 });
  });

  it('finds free days and other sessions', () => {
    const days = resolveCalendar(base());
    expect(freeDaysAfter(days, '2026-11-26', 4)).toEqual(['2026-11-28', '2026-11-29']);
    expect(nextOtherSessionDates(days, '2026-11-26').map((d) => d.date)).toEqual(['2026-11-27']);
  });
});
