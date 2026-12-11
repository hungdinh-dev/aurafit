import {
  exercisePoints,
  exerciseProgressList,
  headSetsInPeriod,
  muscleActivity,
  muscleProgress,
  periodOf,
  shiftPeriod,
  summarizeProgress,
} from './report';
import { MUSCLE_HEADS_BY_MUSCLE } from './catalog/muscles';
import type { SetLog } from './types';

const TZ = 'Asia/Ho_Chi_Minh';

const set = (slug: string, at: string, loadKg: number | null, reps: number, extra: Partial<SetLog> = {}): SetLog => ({
  exerciseSlug: slug,
  sessionId: at.slice(0, 10),
  loadKg,
  reps,
  completedAt: at,
  ...extra,
});

describe('periods', () => {
  it('builds day, Monday-based week and calendar month', () => {
    expect(periodOf('day', '2026-12-10')).toEqual({ kind: 'day', start: '2026-12-10', end: '2026-12-10' });
    expect(periodOf('week', '2026-12-10')).toEqual({ kind: 'week', start: '2026-12-07', end: '2026-12-13' });
    expect(periodOf('month', '2026-02-14')).toEqual({ kind: 'month', start: '2026-02-01', end: '2026-02-28' });
  });

  it('shifts by whole periods, months included', () => {
    expect(shiftPeriod(periodOf('week', '2026-12-10'), -1).start).toBe('2026-11-30');
    expect(shiftPeriod(periodOf('day', '2026-12-01'), -1).start).toBe('2026-11-30');
    expect(shiftPeriod(periodOf('month', '2026-03-31'), -1)).toMatchObject({ start: '2026-02-01', end: '2026-02-28' });
    expect(shiftPeriod(periodOf('month', '2026-12-10'), -3).start).toBe('2026-09-01');
    expect(shiftPeriod(periodOf('month', '2026-12-10'), 1).start).toBe('2027-01-01');
  });
});

describe('muscleActivity', () => {
  const sets: SetLog[] = [
    // Tue 8/12 (local) – bench 3 working sets + 1 warm-up
    set('barbell_bench_press', '2026-12-08T03:00:00Z', 40, 10, { isWarmup: true }),
    set('barbell_bench_press', '2026-12-08T03:05:00Z', 60, 8),
    set('barbell_bench_press', '2026-12-08T03:10:00Z', 62.5, 6),
    set('barbell_bench_press', '2026-12-08T03:15:00Z', 62.5, 6),
    // Thu 10/12 – incline DB press 2 sets
    set('incline_dumbbell_press', '2026-12-10T03:00:00Z', 24, 10),
    set('incline_dumbbell_press', '2026-12-10T03:05:00Z', 24, 9),
    // last week – ignored for this week
    set('barbell_bench_press', '2026-12-01T03:00:00Z', 60, 8),
  ];
  const chest = MUSCLE_HEADS_BY_MUSCLE.chest;

  it('counts sessions, exercises, sets and tonnage of the week', () => {
    const a = muscleActivity(sets, chest, periodOf('week', '2026-12-10'), TZ);
    expect(a.sessions).toBe(2);
    expect(a.trainingDays).toBe(2);
    expect(a.workingSets).toBe(5);
    expect(a.weightedSets).toBe(5);
    expect(a.tonnageKg).toBe(60 * 8 + 62.5 * 6 * 2 + 24 * 10 + 24 * 9);
    expect(a.exercises.map((e) => e.slug)).toEqual(['barbell_bench_press', 'incline_dumbbell_press']);
    expect(a.exercises[0]).toMatchObject({ sets: 3, bestLoadKg: 62.5, days: 1 });
    expect(a.buckets).toHaveLength(7);
    expect(a.buckets.find((b) => b.date === '2026-12-08')?.sets).toBe(3);
  });

  it('weights secondary muscles by 0.5', () => {
    const a = muscleActivity(sets, MUSCLE_HEADS_BY_MUSCLE.triceps, periodOf('week', '2026-12-10'), TZ);
    expect(a.workingSets).toBe(5);
    expect(a.weightedSets).toBe(2.5);
  });

  it('buckets a month by week', () => {
    const a = muscleActivity(sets, chest, periodOf('month', '2026-12-10'), TZ);
    expect(a.buckets.map((b) => b.date)).toEqual(['2026-12-01', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
    expect(a.buckets[0]?.sets).toBe(1);
    expect(a.buckets[1]?.sets).toBe(5);
  });

  it('colours the map with weighted sets per head in the period', () => {
    const h = headSetsInPeriod(sets, periodOf('day', '2026-12-08'), TZ);
    expect(h.chest_middle).toBeGreaterThan(0);
    expect(h.rectus_femoris).toBe(0);
  });
});

describe('strength progress', () => {
  const weeks: SetLog[] = [
    set('barbell_bench_press', '2026-11-03T03:00:00Z', 60, 8),
    set('barbell_bench_press', '2026-11-03T03:05:00Z', 60, 7),
    set('barbell_bench_press', '2026-11-17T03:00:00Z', 65, 6),
    set('barbell_bench_press', '2026-12-01T03:00:00Z', 70, 5),
    set('pull_up', '2026-11-03T04:00:00Z', null, 6),
    set('pull_up', '2026-12-01T04:00:00Z', null, 9),
  ];

  it('makes one point per day with the top load and best 1RM', () => {
    const p = exercisePoints(weeks, 'barbell_bench_press', TZ);
    expect(p.map((x) => x.date)).toEqual(['2026-11-03', '2026-11-17', '2026-12-01']);
    expect(p[0]).toMatchObject({ topLoadKg: 60, sets: 2, tonnageKg: 900 });
    expect(p[0]?.oneRmKg).toBe(76);
  });

  it('summarises the 1RM change, and reps for unloaded moves', () => {
    const bench = summarizeProgress(exercisePoints(weeks, 'barbell_bench_press', TZ), 'barbell_bench_press');
    expect(bench.metric).toBe('one_rm');
    expect(bench.first).toBe(76);
    expect(bench.last).toBeCloseTo(81.67, 1);
    expect(bench.delta).toBeCloseTo(5.7, 1);
    expect(bench.loadDeltaKg).toBe(10);
    const pull = summarizeProgress(exercisePoints(weeks, 'pull_up', TZ), 'pull_up');
    expect(pull).toMatchObject({ metric: 'reps', first: 6, last: 9, delta: 3, deltaPct: 50 });
  });

  it('lists exercises in range and the muscle trend', () => {
    const list = exerciseProgressList(weeks, { from: '2026-11-10', to: '2026-12-10' }, TZ);
    expect(list.map((e) => e.slug)).toEqual(['barbell_bench_press', 'pull_up']);
    expect(list[0]?.summary.sessions).toBe(2);
    const chest = muscleProgress(weeks, 'chest', { from: '2026-11-01', to: '2026-12-10' }, TZ);
    expect(chest.totalSets).toBe(4);
    expect(chest.exercises.map((e) => e.slug)).toEqual(['barbell_bench_press']);
    expect(chest.avgDeltaPct).not.toBeNull();
    expect(chest.weeks[0]).toMatchObject({ week: '2026-10-26', sets: 0 });
    expect(chest.weeks.find((w) => w.week === '2026-11-02')?.sets).toBe(2);
  });
});
