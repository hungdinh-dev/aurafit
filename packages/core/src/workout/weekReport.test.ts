import {
  defaultReportWeek,
  missingIsolation,
  resolvePlan,
  weekReport,
  weekTips,
  type PlanDay,
  type ReportSession,
} from './weekReport';
import type { SetLog } from './types';

const WEEK = '2026-11-02'; // Monday
const AFTER = '2026-11-09';

const plan = (id: string, name: string, date: string | null, exercises: [string, number][]): PlanDay => ({
  id,
  name,
  date,
  exercises: exercises.map(([exerciseSlug, sets]) => ({ exerciseSlug, sets })),
});
const session = (id: string, date: string, p: PlanDay | null, minutes = 60): ReportSession => ({
  id,
  date,
  minutes,
  plannedId: p?.id ?? null,
  name: p?.name ?? null,
  plannedSets: p ? p.exercises.reduce((n, e) => n + e.sets, 0) : null,
});
const logs = (sessionId: string, date: string, slug: string, count: number, extra: Partial<SetLog> = {}): SetLog[] =>
  Array.from({ length: count }, (_, i) => ({
    exerciseSlug: slug,
    sessionId,
    setNo: i + 1,
    loadKg: 50,
    reps: 10,
    completedAt: `${date}T10:0${i}:00Z`,
    ...extra,
  }));

const PUSH = plan('push', 'Push', '2026-11-02', [['barbell_bench_press', 5], ['pec_deck_fly', 5]]);
const LEGS = plan('legs', 'Legs', '2026-11-04', [['barbell_back_squat', 6], ['leg_extension', 4], ['cable_crunch', 2]]);

describe('defaultReportWeek', () => {
  it('opens the finished week on Monday and the running one on other days', () => {
    expect(defaultReportWeek('2026-11-09')).toBe('2026-11-02');
    expect(defaultReportWeek('2026-11-10')).toBe('2026-11-09');
    expect(defaultReportWeek('2026-11-15')).toBe('2026-11-09');
  });
});

describe('resolvePlan', () => {
  it('keeps the old sessions that were trained when the program was replaced mid-week', () => {
    const oldLower = plan('old-lower', 'Lower', null, [['leg_press', 3]]);
    const newLower = plan('new-lower', 'Lower', '2026-11-07', [['leg_press', 4]]);
    const upper = plan('new-upper', 'Upper', '2026-11-06', [['barbell_row', 4]]);
    expect(resolvePlan([oldLower], [upper, newLower]).map((p) => p.id)).toEqual(['old-lower', 'new-upper']);
  });

  it('counts a scheduled session once and keeps the other one of the same name', () => {
    const a = plan('a', 'Full Body', '2026-11-02', []);
    const b = plan('b', 'Full Body', '2026-11-04', []);
    expect(resolvePlan([a], [a, b]).map((p) => p.id)).toEqual(['a', 'b']);
  });
});

describe('weekReport', () => {
  const sets = [
    ...logs('s1', '2026-11-02', 'barbell_bench_press', 5),
    ...logs('s1', '2026-11-02', 'pec_deck_fly', 5),
    ...logs('s2', '2026-11-04', 'barbell_back_squat', 3),
    ...logs('s0', '2026-10-27', 'barbell_bench_press', 4),
    // A cancelled workout: its session is not in the list.
    ...logs('cancelled', '2026-11-03', 'barbell_row', 5),
  ];
  const sessions = [
    session('s0', '2026-10-27', null, 30),
    session('s2', '2026-11-04', LEGS, 25),
    session('s1', '2026-11-02', PUSH, 70),
  ];
  const report = weekReport({ week: WEEK, today: AFTER, sets, sessions, plan: [PUSH, LEGS] });
  const muscle = (code: string) => report.muscles.find((m) => m.muscle === code)!;

  it('adds up the week and the one before, without cancelled workouts', () => {
    expect(report.totals).toEqual({ sessions: 2, sets: 13, tonnageKg: 6500, minutes: 95, exercises: 3 });
    expect(report.previous).toMatchObject({ sessions: 1, sets: 4, minutes: 30 });
    expect(report.planned).toEqual({ sessions: 2, sets: 22 });
    expect(report.running).toBe(false);
  });

  it('lists the days in order with done and planned sets', () => {
    expect(report.days.map((d) => [d.name, d.sets, d.plannedSets])).toEqual([
      ['Push', 10, 10],
      ['Legs', 3, 12],
    ]);
  });

  it('splits direct and assisting sets and tells why a muscle is under the target', () => {
    expect(muscle('chest')).toMatchObject({ sets: 10, direct: 10, assisting: 0, planned: 10, level: 'in', gap: null });
    expect(muscle('triceps')).toMatchObject({ sets: 2.5, direct: 0, assisting: 2.5, level: 'low', gap: 'plan_low' });
    expect(muscle('quads')).toMatchObject({ sets: 3, planned: 10, level: 'low', gap: 'not_done' });
    expect(muscle('calves')).toMatchObject({ sets: 0, planned: 0, level: 'none', gap: 'plan_none' });
    expect(report.muscles).toHaveLength(13);
    expect(report.minor.map((m) => m.muscle)).toContain('forearms');
  });

  it('counts compound and isolation sets and finds the missing isolation', () => {
    expect([report.compound, report.isolation]).toEqual([8, 5]);
    expect(missingIsolation(report)).toMatchObject({ muscle: 'quads', compound: 3, plannedIsolation: 4 });
  });

  it('leaves warm-ups out, and sets far from failure out of the muscle counts only', () => {
    const r = weekReport({
      week: WEEK,
      today: AFTER,
      sessions: [session('s', WEEK, null)],
      plan: null,
      sets: [
        ...logs('s', WEEK, 'pec_deck_fly', 1, { isWarmup: true }),
        ...logs('s', WEEK, 'pec_deck_fly', 2, { rir: 5 }),
        ...logs('s', WEEK, 'pec_deck_fly', 3, { rir: 2 }),
      ],
    });
    expect(r.totals.sets).toBe(5);
    expect(r.muscles.find((m) => m.muscle === 'chest')).toMatchObject({ sets: 3, planned: null, gap: null });
    expect(r.planned).toBeNull();
  });

  it('shows a planned day without a workout once it is over', () => {
    const of = (today: string) => weekReport({ week: WEEK, today, sets: [], sessions: [], plan: [PUSH, LEGS] });
    expect(of('2026-11-04').days.map((d) => [d.name, d.sessionId])).toEqual([['Push', null]]);
    expect(of(AFTER).days).toHaveLength(2);
    const rotation = weekReport({ week: WEEK, today: AFTER, sets: [], sessions: [], plan: [{ ...PUSH, date: null }] });
    expect(rotation.days).toHaveLength(1);
  });

  it('compares a running week with the same days of the week before', () => {
    const later = [...sets, ...logs('s9', '2026-10-31', 'barbell_row', 6)];
    const r = weekReport({
      week: WEEK,
      today: '2026-11-04',
      sets: later,
      sessions: [...sessions, session('s9', '2026-10-31', null)],
      plan: null,
    });
    expect(r.running).toBe(true);
    expect(r.previous.sets).toBe(4);
  });

  describe('weekTips', () => {
    it('asks to finish cut sessions, then adds one exercise per small muscle, three hints at most', () => {
      const tips = weekTips(report, [PUSH, LEGS]);
      expect(tips).toHaveLength(3);
      expect(tips[0]).toMatchObject({ kind: 'finish', days: ['Legs'] });
      expect((tips[0] as { muscles: { muscle: string }[] }).muscles.map((m) => m.muscle)).toEqual(['quads']);
      expect(tips.slice(1).every((t) => t.kind === 'add')).toBe(true);
    });

    it('names only the muscles of the cut session while the week is running', () => {
      const r = weekReport({
        week: WEEK,
        today: WEEK,
        sets: logs('s1', WEEK, 'barbell_bench_press', 2),
        sessions: [session('s1', WEEK, PUSH)],
        plan: [PUSH, LEGS],
      });
      const tip = weekTips(r, [PUSH, LEGS])[0] as { days: string[]; muscles: { muscle: string }[] };
      expect(tip.days).toEqual(['Push']);
      expect(tip.muscles.map((m) => m.muscle)).toEqual(['chest']);
    });

    it('puts abs work on a day without abs and never repeats an exercise of the plan', () => {
      const next = [PUSH, LEGS, plan('full', 'Full', '2026-11-13', [
        ['lat_pulldown', 10], ['seated_cable_row', 10], ['dumbbell_curl', 10], ['cable_pushdown', 10], ['machine_shoulder_press', 10],
        ['dumbbell_lateral_raise', 10], ['face_pull', 10], ['lying_leg_curl', 10], ['hip_thrust', 10], ['calf_raise', 10],
      ])];
      const tip = weekTips(report, next).find((t) => t.kind === 'add')!;
      expect(tip).toMatchObject({ muscle: 'abs', planned: 2, dayId: 'push' });
      expect(tip).not.toMatchObject({ exerciseSlug: 'cable_crunch' });
    });

    it('says nothing about a muscle the next plan already covers, or without a plan', () => {
      const calves = plan('c', 'Calves', '2026-11-10', [['calf_raise', 12]]);
      expect(weekTips(report, [PUSH, LEGS, calves]).some((t) => t.kind === 'add' && t.muscle === 'calves')).toBe(false);
      expect(weekTips(report, [])).toEqual([]);
    });
  });
});
