import { workout } from '@aurafit/core';

import { dayEditDrafts, dayEditOptions, dayEditWant } from '../calendar/dayEdit';
import { previewOverrides, type OverrideDraft } from '../calendar/model';
import {
  canUndo,
  isPlaced,
  makeUpDays,
  movedTo,
  nextFreeDay,
  placeSession,
  settleDrafts,
  weekHistory,
  type PlacedSession,
} from '../calendar/placeSession';
import { swapDrafts, swapTargets, swapWant, type SwapMode } from '../calendar/swapToday';
import type { SplitTag } from '../split';

// The PO's week (2/1/2027): Push and Pull trained, Legs moved to Thursday, Upper missed on Friday 1/1.
const session = (name: string, weekNo: number, dayOfWeek: number, rotationIndex: number | null): workout.CalendarSession => ({
  id: `${name}${weekNo}`,
  name,
  weekNo,
  dayOfWeek,
  rotationIndex,
  isDeload: false,
  focus: 'upper',
});
const weekOf = (n: number) => [
  session('Push', n, 1, 0),
  session('Pull', n, 2, 1),
  session('Legs', n, 3, 2),
  session('Upper', n, 5, 3),
  session('Lower', n, 6, 4),
];
const SESSIONS = [session('Lower', 1, 6, null), ...weekOf(2), ...weekOf(3)];
const byId = new Map(SESSIONS.map((s) => [s.id, s] as const));
const tagOf = (id: string) => (byId.get(id)?.name.toLowerCase() ?? null) as SplitTag | null;
const program: workout.CalendarProgram = {
  startedOn: '2026-12-21',
  totalWeeks: 3,
  scheduleMode: 'weekday',
  daysPerWeek: 5,
  nextRotationIndex: 0,
  sessions: SESSIONS,
};
const [FRI, SAT, SUN] = ['2027-01-01', '2027-01-02', '2027-01-03'];
const override = (localDate: string, patch: Partial<workout.CalendarOverride>): workout.CalendarOverride => ({
  id: localDate,
  localDate,
  kind: 'swap',
  action: 'keep',
  toDate: null,
  replacementSessionId: null,
  sport: null,
  minutes: null,
  intensity: null,
  batchId: null,
  note: null,
  ...patch,
});
const LEGS = override('2026-12-30', { kind: 'moved', action: 'move', toDate: '2026-12-31' });

function setup(overrides: workout.CalendarOverride[] = [LEGS], opts: { today?: string; done?: string[]; to?: string } = {}) {
  const done = opts.done ?? ['2026-12-28', '2026-12-29', '2026-12-31'];
  const resolveAll = (o: readonly workout.CalendarOverride[], to = opts.to ?? SUN) =>
    workout.resolveCalendar({
      program,
      from: '2026-12-28',
      to,
      today: opts.today ?? SAT,
      done: done.map((d) => ({ id: d, localDate: d, plannedSessionId: null, sets: 9 })),
      overrides: o,
      recurring: [],
    });
  const resolve = (drafts: readonly OverrideDraft[], to?: string) => resolveAll(previewOverrides(overrides, drafts), to);
  return { week: resolveAll(overrides), resolve };
}
const names = (days: readonly workout.CalendarDay[]) => days.map((d) => d.session?.name ?? '-').join(' ');
const settle = (s: ReturnType<typeof setup>, p: Pick<PlacedSession, 'drafts' | 'want'>) =>
  settleDrafts({ week: s.week, want: p.want, drafts: p.drafts, resolve: s.resolve });

describe('making up a missed session (WRK-47)', () => {
  it('Upper of Friday on Saturday: Lower moves to Sunday, Friday is a rest day, next week stays', () => {
    const s = setup();
    expect(names(s.week)).toBe('Push Pull - Legs Upper Lower -');
    const placed = placeSession({ week: s.week, date: SAT, session: byId.get('Upper2')!, displaced: 'later' });
    expect(placed.makesUpFor).toBe(FRI);
    expect(placed.displaced).toEqual({ session: expect.objectContaining({ id: 'Lower2' }), to: SUN });
    const after = s.resolve(settle(s, placed), '2027-01-10');
    expect(names(after)).toBe('Push Pull - Legs - Upper Lower Push Pull Legs - Upper Lower -');
    expect(after.find((d) => d.date === FRI)!.status).toBe('rest');
  });

  it('offers the days left in the week, and links a session already put there', () => {
    const s = setup([LEGS, override(SAT, { action: 'instead', replacementSessionId: 'Upper2' })]);
    expect(makeUpDays(s.week, FRI, SAT).map((d) => d.date)).toEqual([SAT, SUN]);
    expect(makeUpDays(s.week, '2026-12-28', SAT)).toEqual([]);
    const placed = placeSession({ week: s.week, date: SAT, session: byId.get('Upper2')!, displaced: 'later' });
    expect(placed.displaced).toBeNull();
    expect(placed.drafts.map((d) => [d.localDate, d.action])).toEqual([[FRI, 'replace'], [SAT, 'instead']]);
  });

  it('a trained day is not offered', () => {
    const s = setup([LEGS], { done: ['2026-12-28', '2026-12-29', '2026-12-31', SAT] });
    expect(makeUpDays(s.week, FRI, SAT).map((d) => d.date)).toEqual([SUN]);
  });

  it('without a free day the other session is skipped this week', () => {
    const s = setup([LEGS, override(SUN, { action: 'instead', replacementSessionId: 'Push2' })]);
    const placed = placeSession({ week: s.week, date: SAT, session: byId.get('Upper2')!, displaced: 'later' });
    expect(placed.displaced?.to).toBeNull();
    expect(names(s.resolve(settle(s, placed)))).toBe('Push Pull - Legs - Upper Push');
  });

  it('keeps a sport noted on the day', () => {
    const s = setup([LEGS, override(SUN, { kind: 'sport', sport: 'football', minutes: 90, intensity: 'hard' })]);
    const placed = placeSession({ week: s.week, date: SUN, session: byId.get('Upper2')!, displaced: 'later' });
    expect(s.resolve(settle(s, placed)).find((d) => d.date === SUN)).toMatchObject({
      session: { name: 'Upper' },
      activities: [{ sport: 'football', minutes: 90 }],
    });
  });

  it('says where the session went, and can be undone until it is trained', () => {
    const batch = [
      override(FRI, { kind: 'skipped', action: 'replace', batchId: 'b', plannedSessionId: 'Upper2' }),
      override(SAT, { action: 'instead', replacementSessionId: 'Upper2', batchId: 'b' }),
      override(SUN, { action: 'instead', replacementSessionId: 'Lower2', batchId: 'b' }),
    ];
    const open = setup([LEGS, ...batch]);
    const friday = open.week.find((d) => d.date === FRI)!;
    expect(movedTo(friday, batch, byId)).toEqual({ name: 'Upper', date: SAT });
    expect(movedTo({ ...friday, override: { ...batch[0]!, plannedSessionId: 'Legs2' } }, batch, byId)).toBeNull();
    const map = (w: workout.CalendarDay[]) => new Map(w.map((d) => [d.date, d] as const));
    expect(canUndo(batch[0]!, batch, map(open.week))).toBe(true);
    expect(canUndo(batch[0]!, batch, map(setup([LEGS, ...batch], { done: [SAT] }).week))).toBe(false);
  });
});

describe('changing a later day (L1d)', () => {
  const upperToday = [LEGS, override(SAT, { action: 'instead', replacementSessionId: 'Upper2' })];
  const options = (s: ReturnType<typeof setup>, date = SUN) =>
    dayEditOptions({
      date,
      today: SAT,
      week: s.week,
      tags: ['push', 'pull', 'legs', 'upper', 'lower'],
      tagOf,
      rotation: false,
      program: { sessions: SESSIONS, weekNo: 2 },
    });

  it('every session of the program can be picked, also one that left the week', () => {
    const s = setup(upperToday);
    const list = options(s);
    expect(list.every((o) => !o.disabled)).toBe(true);
    expect(list.find((o) => o.pick === 'lower')).toMatchObject({ target: null, session: { id: 'Lower2' } });
    expect(weekHistory(s.week, list.find((o) => o.pick === 'push')!.session!)).toEqual({ status: 'done', date: '2026-12-28' });
    const placed = placeSession({ week: s.week, date: SUN, session: byId.get('Lower2')!, displaced: 'later' });
    expect(names(s.resolve(settle(s, placed), '2027-01-10'))).toBe('Push Pull - Legs Upper Upper Lower Push Pull Legs - Upper Lower -');
  });

  it('rest on a day with a copied session takes only that session off', () => {
    const s = setup([...upperToday, override(SUN, { action: 'instead', replacementSessionId: 'Lower2' })]);
    expect(isPlaced(s.week.find((d) => d.date === SUN)!)).toBe(true);
    const drafts = dayEditDrafts({ date: SUN, pick: 'rest', current: 'lower', target: null, placed: true });
    expect(names(s.resolve(settle(s, { drafts, want: new Map([[SUN, null]]) }), '2027-01-10'))).toBe(
      'Push Pull - Legs Upper Upper - Push Pull Legs - Upper Lower -'
    );
  });

  it('Upper on Sunday really gives Upper when Saturday’s Upper was itself a change', () => {
    const s = setup(upperToday);
    const target = options(s).find((o) => o.pick === 'upper')!.target;
    expect(target).toBe(SAT);
    const drafts = dayEditDrafts({ date: SUN, pick: 'upper', current: 'rest', target });
    // The row alone brings Lower back (the bug of 2/1/2027).
    expect(names(s.resolve(drafts))).toBe('Push Pull - Legs Upper - Lower');
    const settled = settle(s, { drafts, want: dayEditWant({ date: SUN, target, week: s.week }) });
    expect(names(s.resolve(settled))).toBe('Push Pull - Legs Upper - Upper');
  });
});

describe('changing today (T1f)', () => {
  const pick = (s: ReturnType<typeof setup>, name: string, mode: SwapMode, today = SAT) => {
    const target = swapTargets({ today, week: s.week, rotation: false, program: { sessions: SESSIONS, weekNo: 2 } }).find(
      (t) => t.session?.name === name
    )!;
    const freeDay = nextFreeDay(s.week, today);
    const input = { today, week: s.week, target, mode, freeDay };
    return settle(s, { drafts: swapDrafts({ ...input, hasSession: true }), want: swapWant(input) });
  };

  it('Upper today: Lower goes to Sunday, or is skipped', () => {
    const s = setup();
    expect(names(s.resolve(pick(s, 'Upper', 'later')))).toBe('Push Pull - Legs - Upper Lower');
    expect(names(s.resolve(pick(s, 'Upper', 'instead')))).toBe('Push Pull - Legs - Upper -');
  });

  it('any chain of changes gives the week the sheet showed', () => {
    // Monday: trade days, then put a third session on a day of the trade, for every pair of picks.
    const today = '2026-12-28';
    const all: SwapMode[] = ['swap', 'later', 'instead'];
    for (const first of ['Pull', 'Legs', 'Upper', 'Lower']) {
      for (const m1 of all.filter((m) => m !== 'later')) {
        const a = setup([], { today, done: [] });
        const saved = previewOverrides([], pick(a, first, m1, today));
        const b = setup(saved, { today, done: [] });
        for (const t of swapTargets({ today, week: b.week, rotation: false, program: { sessions: SESSIONS, weekNo: 2 } })) {
          if (t.pick !== 'session') continue;
          const freeDay = nextFreeDay(b.week, today);
          for (const mode of t.date ? (['swap', 'instead'] as const) : (['later', 'instead'] as const)) {
            const input = { today, week: b.week, target: t, mode, freeDay };
            const want = swapWant(input);
            const after = b.resolve(settle(b, { drafts: swapDrafts({ ...input, hasSession: true }), want }));
            const expected = b.week.map((d) => (want.has(d.date) ? want.get(d.date)?.name : d.session?.name) ?? '-').join(' ');
            expect(`${first} ${m1} → ${t.session!.name} ${mode}: ${names(after)}`).toBe(`${first} ${m1} → ${t.session!.name} ${mode}: ${expected}`);
          }
        }
      }
    }
  });
});
