import { workout } from '@aurafit/core';

import {
  DRAFT_DEFAULTS,
  draftFromParams,
  draftToParams,
  loggedSets,
  optionsFor,
  overrideRows,
  overridesFor,
  previewOverrides,
  recommendedOption,
  toOverride,
  toRecurring,
  type DayChangeDraft,
} from '../calendar/model';

const draft = (patch: Partial<DayChangeDraft> = {}): DayChangeDraft => ({ ...DRAFT_DEFAULTS, date: '2026-12-19', ...patch });

describe('draft params', () => {
  it('round-trips through the URL', () => {
    const d = draft({ reason: 'busy', busyDays: 3, repeat: true, sport: 'badminton', intensity: 'hard', minutes: 60 });
    expect(draftFromParams(draftToParams(d), '2026-12-15')).toEqual(d);
  });

  it('falls back on bad values', () => {
    const d = draftFromParams({ date: '2026-13-40', reason: 'x', sport: 'chess', minutes: '9999', busyDays: '0' }, '2026-12-15');
    expect(d.date).toBe('2026-12-15');
    expect(d.reason).toBe('sport');
    expect(d.sport).toBe('football');
    expect(d.minutes).toBe(240);
    expect(d.busyDays).toBe(1);
  });
});

describe('loggedSets', () => {
  const day = (sessions: { id: string; setCount: number }[]) => {
    const [d] = workout.resolveCalendar({
      program: null,
      from: '2026-12-15',
      to: '2026-12-15',
      today: '2026-12-15',
      done: sessions.map((s) => ({ id: s.id, localDate: '2026-12-15', plannedSessionId: null, sets: s.setCount })),
      overrides: [],
      recurring: [],
    });
    return d!;
  };

  it('is what was logged in the workout the day shows, not the plan', () => {
    const one = [{ id: 'w1', setCount: 1 }];
    expect(loggedSets(day(one), one)).toBe(1);
    // An empty workout on the same day does not hide the real one.
    const two = [{ id: 'empty', setCount: 0 }, ...one];
    expect(loggedSets(day(two), two)).toBe(1);
  });

  it('is unknown on a day without a finished workout', () => {
    expect(loggedSets(day([]), [])).toBeNull();
  });
});

describe('options', () => {
  it('per reason, without replace / move in rotation mode', () => {
    expect(optionsFor(draft(), { hasSession: true, rotation: false })).toEqual(['replace', 'shift', 'lighter', 'keep']);
    expect(optionsFor(draft(), { hasSession: true, rotation: true })).toEqual(['shift', 'lighter', 'keep']);
    expect(optionsFor(draft({ reason: 'busy' }), { hasSession: true, rotation: false })).toEqual(['shift', 'move', 'replace']);
    expect(optionsFor(draft({ reason: 'sick', sick: 'tired' }), { hasSession: true, rotation: false })).toEqual(['lighter', 'shift']);
    expect(optionsFor(draft(), { hasSession: false, rotation: false })).toEqual(['keep']);
  });

  it('recommends the sport suggestion, shift when replace is not offered', () => {
    const s = workout.suggestHandling({ sport: 'football', minutes: 90, intensity: 'hard', sessionMuscles: ['quads', 'hamstrings'] });
    expect(recommendedOption(draft(), ['replace', 'shift', 'lighter', 'keep'], s)).toBe('replace');
    expect(recommendedOption(draft(), ['shift', 'lighter', 'keep'], s)).toBe('shift');
    expect(recommendedOption(draft({ reason: 'busy' }), ['shift', 'move', 'replace'], null)).toBe('shift');
  });
});

describe('overridesFor', () => {
  it('sport → one row with the sport; repeat → none (the weekly rule covers it)', () => {
    expect(overridesFor(draft(), 'replace', null)).toEqual([
      {
        localDate: '2026-12-19',
        kind: 'sport',
        action: 'replace',
        toDate: null,
        sport: 'football',
        minutes: 90,
        intensity: 'moderate',
      },
    ]);
    expect(overridesFor(draft({ repeat: true }), 'replace', null)).toEqual([]);
  });

  it('busy → a row per day, or one move', () => {
    const rows = overridesFor(draft({ reason: 'busy', busyDays: 3 }), 'shift', null);
    expect(rows.map((r) => [r.localDate, r.kind, r.action])).toEqual([
      ['2026-12-19', 'skipped', 'shift'],
      ['2026-12-20', 'skipped', 'shift'],
      ['2026-12-21', 'skipped', 'shift'],
    ]);
    expect(overridesFor(draft({ reason: 'busy' }), 'move', '2026-12-20')).toMatchObject([
      { kind: 'moved', action: 'move', toDate: '2026-12-20' },
    ]);
  });

  it('swap → trade, mobility or rest', () => {
    expect(overridesFor(draft({ reason: 'swap', swap: '2026-12-21' }), 'keep', null)[0]).toMatchObject({
      kind: 'swap',
      action: 'swap',
      toDate: '2026-12-21',
    });
    expect(overridesFor(draft({ reason: 'swap', swap: 'mobility' }), 'keep', null)[0]).toMatchObject({
      kind: 'swap',
      action: 'shift',
      sport: 'mobility',
    });
    expect(overridesFor(draft({ reason: 'swap', swap: 'rest' }), 'keep', null)[0]).toMatchObject({ kind: 'rest', action: 'shift' });
  });
});

describe('rows', () => {
  it('maps DB rows and drafts', () => {
    const o = toOverride({
      id: 'a',
      user_id: 'u',
      program_id: null,
      local_date: '2026-12-19',
      kind: 'weird',
      action: 'shift',
      planned_session_id: null,
      to_date: null,
      replacement_session_id: null,
      sport: 'football',
      minutes: 90,
      intensity: 'extreme',
      batch_id: 'b',
      note: null,
      created_at: '',
    });
    expect(o).toMatchObject({ kind: 'skipped', action: 'shift', intensity: null, batchId: 'b' });
    const r = toRecurring({
      id: 'r',
      user_id: 'u',
      weekday: 4,
      sport: 'football',
      minutes: 90,
      intensity: 'hard',
      action: 'nope',
      starts_on: '2026-12-01',
      ends_on: null,
      created_at: '',
    });
    expect(r).toMatchObject({ weekday: 4, intensity: 'hard', action: 'keep' });

    const drafts = overridesFor(draft({ reason: 'busy', busyDays: 2 }), 'shift', null);
    const rows = overrideRows(drafts, { userId: 'u', programId: 'p', plannedSessionIds: { '2026-12-19': 's1' }, batchId: 'batch' });
    expect(rows[0]).toMatchObject({ user_id: 'u', program_id: 'p', planned_session_id: 's1', batch_id: 'batch' });
    expect(rows[1]!.planned_session_id).toBeNull();
    expect(overrideRows(drafts.slice(0, 1), { userId: 'u', programId: null, plannedSessionIds: {}, batchId: 'x' })[0]!.batch_id).toBeNull();
    expect(rows[0]!.replacement_session_id).toBeNull();
  });

  it('maps the WRK-36 "instead" replacement session both ways', () => {
    const o = toOverride({
      id: 'i',
      user_id: 'u',
      program_id: null,
      local_date: '2026-12-21',
      kind: 'swap',
      action: 'instead',
      planned_session_id: 'push',
      to_date: null,
      replacement_session_id: 'pull',
      sport: null,
      minutes: null,
      intensity: null,
      batch_id: null,
      note: null,
      created_at: '',
    });
    expect(o).toMatchObject({ action: 'instead', replacementSessionId: 'pull' });
    const draft = { localDate: '2026-12-21', kind: 'swap' as const, action: 'instead' as const, toDate: null, sport: null, minutes: null, intensity: null, replacementSessionId: 'pull' };
    const [row] = overrideRows([draft], { userId: 'u', programId: 'p', plannedSessionIds: {}, batchId: null });
    expect(row).toMatchObject({ action: 'instead', replacement_session_id: 'pull' });
    expect(previewOverrides([], [{ ...draft, replacementSessionId: undefined }])[0]!.replacementSessionId).toBeNull();
  });

  it('preview replaces existing overrides on the same dates', () => {
    const existing = [toOverride({
      id: 'old',
      user_id: 'u',
      program_id: null,
      local_date: '2026-12-19',
      kind: 'rest',
      action: 'shift',
      planned_session_id: null,
      to_date: null,
      replacement_session_id: null,
      sport: null,
      minutes: null,
      intensity: null,
      batch_id: null,
      note: null,
      created_at: '',
    })];
    const merged = previewOverrides(existing, overridesFor(draft(), 'keep', null));
    expect(merged).toHaveLength(1);
    expect(merged[0]!.kind).toBe('sport');
  });
});
