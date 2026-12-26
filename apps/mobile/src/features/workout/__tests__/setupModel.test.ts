import { workout } from '@aurafit/core';

import type { ActiveProgram, PlanSession } from '../api';
import { toCalendarProgram } from '../calendar/model';
import { programProgress, pickTodaySession } from '../plan';
import { newPlannedExercise, programWeekdays, scheduleSlots, slotOfSession, slotTargets } from '../schedule';
import {
  DEFAULT_START_MIN,
  EMPTY_DRAFT,
  checkSetup,
  leadSessions,
  overridesForLead,
  previewProgram,
  resolveSetup,
  setupSessions,
  startTimes,
  type SetupAccount,
  type SetupDraft,
} from '../setup/model';
import { sanitizeDraft, useSetupStore } from '../setup/store';

const GYM: workout.EquipmentCode[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith_machine', 'bodyweight', 'pullup_bar'];
const ex = (slug: string, kg: number | null = null): workout.PlannedExercise => ({ ...newPlannedExercise(slug, 1), targetLoadKg: kg });

const account = (extra: Partial<SetupAccount> = {}): SetupAccount => ({
  program: null,
  surveyDays: [1, 2, 3, 5, 6],
  equipment: GYM,
  goal: 'gain_muscle',
  level: 'intermediate',
  usualStart: null,
  today: '2026-12-26',
  ...extra,
});

const planned = (dayOfWeek: number, name: string, exercises: workout.PlannedExercise[], startTime: string | null = null): PlanSession => ({
  id: `${name}-${dayOfWeek}`,
  weekNo: 1,
  dayOfWeek,
  name,
  isDeload: false,
  rotationIndex: 0,
  exercises,
  startTime,
  remindBeforeMin: null,
});

const program = (sessions: PlanSession[], extra: Partial<ActiveProgram> = {}): ActiveProgram => ({
  id: 'p',
  split: 'ppl',
  daysPerWeek: sessions.length,
  totalWeeks: 8,
  startedOn: '2026-12-21',
  scheduleMode: 'weekday',
  nextRotationIndex: 0,
  sessions,
  ...extra,
});

const resolve = (draft: Partial<SetupDraft>, a: SetupAccount) => {
  const d = { ...EMPTY_DRAFT, ...draft };
  const sessions = setupSessions(d, a);
  return { sessions, plan: resolveSetup(d, sessions, a) };
};
const week = (r: ReturnType<typeof resolve>) => r.plan.days.map((d) => [d.dayOfWeek, d.tag]);

describe('setupSessions (WRK-40, step 1)', () => {
  it('starts from AuraFit exercises when there is no program', () => {
    const { sessions } = resolve({}, account());
    expect(sessions.map((s) => s.split)).toEqual(['push', 'pull', 'legs', 'upper', 'lower']);
    expect(sessions.every((s) => s.origin === 'suggested' && s.exercises.length > 0)).toBe(true);
  });

  it('prefers edits, then the current program, and leaves out extras', () => {
    const p = program([planned(1, 'Push', [ex('barbell_bench_press', 60), { ...ex('rope_pushdown'), isExtra: true }]), planned(2, 'Pull', [ex('lat_pulldown')])]);
    const { sessions } = resolve({ sessions: { pull: [ex('lat_pulldown', 55)] } }, account({ program: p }));
    expect(sessions.map((s) => s.origin)).toEqual(['program', 'edited', 'suggested', 'suggested', 'suggested']);
    expect(sessions[0]!.exercises.map((e) => [e.exerciseSlug, e.targetLoadKg])).toEqual([['barbell_bench_press', 60]]);
    expect(sessions[1]!.exercises[0]!.targetLoadKg).toBe(55);
  });

  it('adds session types with ready exercises, and shows those of the current program', () => {
    const { sessions, plan } = resolve({ extras: ['full', 'chest'], weekdays: [1, 4], assign: { 1: 'full' } }, account());
    expect(sessions.map((s) => s.split)).toEqual([...workout.BASE_SPLITS, 'full', 'chest']);
    expect(sessions.every((s) => s.exercises.length >= 4)).toBe(true);
    expect(plan.source).toBe('own');
    expect(plan.days.map((d) => d.split)).toEqual(['full', 'lower']);
    expect(plan.program.split).toBe('upper_lower');

    const p = program([planned(1, 'Full Body', [ex('leg_press', 90)]), planned(3, 'Shoulders', [ex('cable_lateral_raise', 10)])]);
    const current = resolve({ source: 'own' }, account({ program: p }));
    expect(current.sessions.slice(5).map((s) => [s.split, s.origin])).toEqual([['full', 'program'], ['shoulders', 'program']]);
    expect(week(current)).toEqual([[1, 'full'], [3, 'shoulders']]);
    // Removed here: its days go back to the default layout.
    expect(week(resolve({ source: 'own', extras: ['full'] }, account({ program: p })))).toEqual([[1, 'upper'], [3, 'lower']]);
  });
});

describe('resolveSetup (WRK-40, step 2)', () => {
  it('lays the survey days out and saves the fixed loads and times', () => {
    const r = resolve({ source: 'own', sessions: { push: [ex('barbell_bench_press', 60)] }, startMin: 1080, dayStart: { 6: 540 } }, account());
    expect(week(r)).toEqual([[1, 'push'], [2, 'pull'], [3, 'legs'], [5, 'upper'], [6, 'lower']]);
    expect(r.plan.program.weeks[0]!.sessions[0]!.exercises[0]).toMatchObject({ exerciseSlug: 'barbell_bench_press', targetLoadKg: 60 });
    expect(startTimes(r.plan)[1]).toEqual({ startTime: '18:00:00', remindBeforeMin: 30 });
    expect(startTimes(r.plan)[6]!.startTime).toBe('09:00:00');
    expect(r.plan.days.map((d) => d.ownStart)).toEqual([false, false, false, false, true]);
  });

  it('chooses the own program once a session is edited, else the suggestion', () => {
    expect(resolve({}, account()).plan.source).toBe('suggested');
    expect(resolve({ sessions: { legs: [ex('hack_squat', 90)] } }, account()).plan.source).toBe('own');
    const own = program([planned(1, 'Push', [ex('barbell_bench_press')])], { generatorVersion: workout.PERSONAL_VERSION });
    expect(resolve({}, account({ program: own })).plan.source).toBe('own');
  });

  it('keeps fixed loads in the suggested program for the same exercises', () => {
    const { plan } = resolve({ source: 'suggested', sessions: { push: [ex('barbell_bench_press', 60)] } }, account());
    const loads = plan.program.weeks.flatMap((w) => w.sessions.flatMap((s) => s.exercises.filter((e) => e.exerciseSlug === 'barbell_bench_press')));
    expect(loads.length).toBeGreaterThan(0);
    expect(loads.every((e) => e.targetLoadKg === 60 && !e.isExtra)).toBe(true);
  });

  it('keeps the order and times of the current program while its days are unchanged', () => {
    const p = program([planned(1, 'Upper A', [ex('lat_pulldown')], '19:00:00'), planned(4, 'Push', [ex('barbell_bench_press')], '19:00:00')]);
    const a = account({ program: p, usualStart: 600 });
    const same = resolve({ source: 'own' }, a);
    expect(week(same)).toEqual([[1, 'upper'], [4, 'push']]);
    expect(same.plan.startMin).toBe(1140);
    expect(same.plan.remind).toBe(false);
    expect(week(resolve({ source: 'own', weekdays: [1, 3, 5] }, a))).toEqual([[1, 'push'], [3, 'pull'], [5, 'legs']]);
    expect(week(resolve({ source: 'own', assign: { 4: 'lower' } }, a))).toEqual([[1, 'upper'], [4, 'lower']]);
  });

  it('uses the usual training time, else 18:00', () => {
    expect(resolve({}, account({ usualStart: 1050 })).plan.startMin).toBe(1050);
    expect(resolve({}, account()).plan.startMin).toBe(DEFAULT_START_MIN);
  });
});

describe('checks and preview (WRK-40, step 3)', () => {
  it('reports empty days, missing loads once per exercise and sessions over the window', () => {
    const long = Array.from({ length: 8 }, () => ex('hack_squat', 90));
    const { plan } = resolve(
      { source: 'own', weekdays: [1, 2, 4, 5], sessions: { upper: [ex('lat_pulldown')], lower: long }, assign: { 5: 'push' }, windowMin: 45 },
      account()
    );
    const empty = resolve({ source: 'own', weekdays: [1, 2], sessions: { upper: [] } }, account()).plan;
    const c = checkSetup({ ...plan, days: plan.days.filter((d) => d.tag !== 'push') });
    expect(c.noLoad).toBe(1);
    expect(c.tooLong.map((d) => d.tag)).toEqual(['lower']);
    expect(checkSetup(empty).emptyDays.map((d) => d.tag)).toEqual(['upper']);
  });

  it('previews the same sessions that are saved', () => {
    const { plan } = resolve({ source: 'own' }, account());
    const p = previewProgram(plan, '2026-12-26', (i) => workout.PERSONAL_SPLITS[i]!);
    expect(p.sessions).toHaveLength(40);
    expect(p.sessions[0]).toMatchObject({ dayOfWeek: 1, name: 'push', startTime: '18:00:00', isDeload: false });
    expect(new Set(p.sessions.map((s) => s.id)).size).toBe(40);
  });
});

describe('start next week (WRK-40)', () => {
  // Saturday 26/12; the old program runs from Monday 21/12.
  const today = '2026-12-26';
  const old = program([
    planned(1, 'Push', [ex('barbell_bench_press', 60)], '19:00:00'),
    planned(4, 'Pull', [ex('lat_pulldown', 50)]),
    planned(6, 'Lower', [ex('hack_squat', 90)]),
  ]);
  const override = (o: Partial<workout.CalendarOverride>): workout.CalendarOverride => ({
    id: 'o', localDate: '2026-12-24', kind: 'swap', action: 'swap', toDate: null, sport: null, minutes: null, intensity: null,
    batchId: null, note: null, replacementSessionId: null, ...o,
  });
  const lay = (p: ActiveProgram, overrides: workout.CalendarOverride[], from = '2026-12-21', to = '2026-12-27') =>
    workout.resolveCalendar({ program: toCalendarProgram(p), from, to, today, done: [], overrides, recurring: [] });
  const byId = (p: ActiveProgram) => new Map(p.sessions.map((s) => [s.id, s] as const));
  const names = (days: workout.CalendarDay[]) => days.map((d) => d.session?.name ?? '-').join(' ');
  const saved = (overrides: workout.CalendarOverride[] = []) => {
    const { plan } = resolve({ source: 'own', weekdays: [1, 3, 5], start: 'nextWeek' }, account({ program: old }));
    const lead = leadSessions(lay(old, overridesForLead(overrides, today)), byId(old));
    return previewProgram(plan, today, (i) => workout.PERSONAL_SPLITS[i]!, lead);
  };

  it('is the default in the middle of a running program only', () => {
    expect(resolve({}, account({ program: old })).plan).toMatchObject({ start: 'nextWeek', startsOn: '2026-12-28' });
    expect(resolve({}, account({ program: old, today: '2026-12-28' })).plan).toMatchObject({ start: 'today', startsOn: '2026-12-28' });
    expect(resolve({}, account()).plan).toMatchObject({ start: 'today', startsOn: today });
    expect(resolve({ start: 'today' }, account({ program: old })).plan.startsOn).toBe(today);
  });

  it('keeps this week as it is and starts week 1 on Monday', () => {
    const p = saved();
    expect(p).toMatchObject({ startedOn: '2026-12-21', totalWeeks: 9 });
    expect(names(lay(p, []))).toBe('Push - - Pull - Lower -');
    expect(names(lay(p, [], '2026-12-28', '2027-01-03'))).toBe('push - pull - legs - -');
    expect(p.sessions[0]).toMatchObject({ startTime: '19:00:00', exercises: [{ targetLoadKg: 60 }] });
    expect(programProgress(p, today)).toEqual({ week: 0, total: 8, startsOn: '2026-12-28' });
    expect(programProgress(p, '2027-01-05')).toMatchObject({ week: 2 });
    expect(pickTodaySession(p, today, []).session?.name).toBe('Lower');
    expect(workout.programEnd(toCalendarProgram(p))).toBe('2027-02-21');
  });

  it('shows the same week after saving when days were changed', () => {
    const cases: workout.CalendarOverride[][] = [
      [override({ toDate: '2026-12-26' })],
      [override({ kind: 'moved', action: 'move', toDate: '2026-12-25' })],
      [override({ kind: 'rest', action: 'shift' })],
      [override({ kind: 'sport', action: 'replace', sport: 'football' })],
      [override({ localDate: today, kind: 'swap', action: 'instead', replacementSessionId: 'Pull-4' })],
    ];
    for (const o of cases) {
      expect(names(lay(saved(o), o))).toBe(names(lay(old, o)));
      // Nothing of the old week runs into the new schedule.
      expect(names(lay(saved(o), o, '2026-12-28', '2027-01-03'))).toBe('push - pull - legs - -');
    }
  });

  it('edits and the next setup use the new schedule, not the week kept', () => {
    const p = saved();
    expect(programWeekdays(p, today)).toEqual([1, 3, 5]);
    expect(scheduleSlots(p, today).find((s) => s.dayOfWeek === 6)!.session).toBeNull();
    const slot = slotOfSession(p, 'draft-lead-6', today)!;
    expect(slotTargets(p, slot, today).map((s) => s.id)).toEqual(['draft-lead-6']);
    expect(week(resolve({}, account({ program: { ...p, generatorVersion: workout.PERSONAL_VERSION } })))).toEqual([[1, 'push'], [3, 'pull'], [5, 'legs']]);
  });

  it('starts with an empty week when there was no program', () => {
    const { plan } = resolve({ start: 'nextWeek', weekdays: [1, 3, 5], source: 'own' }, account());
    const p = previewProgram(plan, today, (i) => workout.PERSONAL_SPLITS[i]!, []);
    expect(names(lay(p, []))).toBe('- - - - - - -');
    expect(programProgress(p, today)).toMatchObject({ week: 0, total: 8 });
  });
});

describe('setup draft store (WRK-40)', () => {
  beforeEach(() => useSetupStore.getState().clear());

  it('keeps hand-picked sessions on the days that stay', () => {
    const s = useSetupStore.getState();
    s.setWeek({ 1: 'push', 4: 'lower' });
    s.setWeekdays([1, 3]);
    expect(useSetupStore.getState()).toMatchObject({ weekdays: [1, 3], assign: { 1: 'push' } });
  });

  it('adds and removes a session type with its exercises and days', () => {
    const s = useSetupStore.getState();
    s.addExtra('full', []);
    s.addExtra('chest', ['full']);
    s.setSession('full', [ex('leg_press', 90)]);
    s.setWeek({ 1: 'full', 3: 'push' });
    expect(sanitizeDraft(JSON.parse(JSON.stringify(useSetupStore.getState()))).extras).toEqual(['full', 'chest']);
    s.removeExtra('full', ['full', 'chest']);
    expect(useSetupStore.getState()).toMatchObject({ extras: ['chest'], sessions: {}, assign: { 3: 'push' } });
  });

  it('after saving keeps only the edited sessions the program does not use', () => {
    const s = useSetupStore.getState();
    s.setSession('push', [ex('barbell_bench_press', 60)]);
    s.setSession('legs', [ex('hack_squat', 90)]);
    s.addExercise('legs', 'leg_press');
    s.setTime(1080, 75, true);
    s.finish(['push']);
    const after = useSetupStore.getState();
    expect(Object.keys(after.sessions)).toEqual(['legs']);
    expect(after.sessions.legs!.map((e) => e.exerciseSlug)).toEqual(['hack_squat', 'leg_press']);
    expect(after.startMin).toBeNull();
  });

  it('reads a stored draft field by field', () => {
    expect(sanitizeDraft('x')).toEqual(EMPTY_DRAFT);
    const d = sanitizeDraft({ weekdays: [1, 9], startMin: 1080, assign: { 2: 'pull' }, sessions: { push: [ex('barbell_bench_press', 60)] }, source: 'own' });
    expect(d).toMatchObject({ weekdays: null, startMin: 1080, assign: { 2: 'pull' }, source: 'own' });
    expect(d.sessions.push).toHaveLength(1);
    expect(sanitizeDraft({ sessions: { push: [{ exerciseSlug: 'gone' }] } }).sessions).toEqual({});
  });
});
