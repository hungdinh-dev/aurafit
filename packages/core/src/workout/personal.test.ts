import type { PlannedExercise } from './backup';
import { deloadExercise } from './generator';
import {
  PERSONAL_DELOAD_EVERY,
  PERSONAL_LAYOUTS,
  PERSONAL_VERSION,
  buildPersonalProgram,
  fillLoads,
  layoutPersonalWeek,
  missingLoads,
  plannedFromSets,
} from './personal';
import type { SetLog } from './types';

const ex = (exerciseSlug: string, targetLoadKg: number | null = null): PlannedExercise => ({
  exerciseSlug,
  sortOrder: 9,
  sets: 4,
  repMin: 8,
  repMax: 12,
  targetRir: 2,
  restSec: 90,
  targetLoadKg,
  backupExerciseSlug: null,
  isExtra: false,
});

const log = (exerciseSlug: string, setNo: number, loadKg: number | null, reps: number, extra: Partial<SetLog> = {}): SetLog => ({
  exerciseSlug,
  setNo,
  loadKg,
  reps,
  completedAt: `2026-12-25T11:${String(setNo).padStart(2, '0')}:00Z`,
  ...extra,
});

describe('layoutPersonalWeek (WRK-40)', () => {
  it('lays the PO example Mon Tue Wed Fri Sat as Push, Pull, Legs, Upper, Lower', () => {
    expect(layoutPersonalWeek([6, 1, 2, 3, 5])).toEqual({ 1: 'push', 2: 'pull', 3: 'legs', 5: 'upper', 6: 'lower' });
  });

  it('has a session for every number of days', () => {
    for (let n = 1; n <= 7; n++) expect(PERSONAL_LAYOUTS[n]).toHaveLength(n);
    expect(layoutPersonalWeek([])).toEqual({});
  });
});

describe('buildPersonalProgram (WRK-40)', () => {
  const program = buildPersonalProgram({
    goal: 'gain_muscle',
    sessionMinutes: 75,
    days: [
      { dayOfWeek: 6, split: 'lower', exercises: [ex('hack_squat', 90)] },
      { dayOfWeek: 1, split: 'push', exercises: [ex('barbell_bench_press', 60), ex('rope_pushdown', 30)] },
      { dayOfWeek: 3, split: 'legs', exercises: [] },
    ],
  });

  it('repeats the week with the fixed loads and leaves out empty days', () => {
    expect(program).toMatchObject({ split: 'ppl', daysPerWeek: 2, sessionMinutes: 75, scheduleMode: 'weekday', totalWeeks: 8, generatorVersion: PERSONAL_VERSION });
    expect(program.weeks).toHaveLength(8);
    const w1 = program.weeks[0]!.sessions;
    expect(w1.map((s) => [s.dayOfWeek, s.code])).toEqual([[1, 'push'], [6, 'lower']]);
    expect(w1[0]!.exercises.map((e) => [e.sortOrder, e.targetLoadKg])).toEqual([[1, 60], [2, 30]]);
  });

  it('makes every 5th week a deload, loads kept', () => {
    const deload = program.weeks.filter((w) => w.isDeload).map((w) => w.weekNo);
    expect(deload).toEqual([PERSONAL_DELOAD_EVERY]);
    const e = program.weeks[4]!.sessions[1]!.exercises[0]!;
    expect(e).toEqual(deloadExercise({ ...ex('hack_squat', 90), sortOrder: 1 }));
    expect(e.targetLoadKg).toBe(90);
  });

  it('is an Upper / Lower program without Push, Pull or Legs', () => {
    const p = buildPersonalProgram({ goal: 'maintain', sessionMinutes: 60, days: [{ dayOfWeek: 2, split: 'upper', exercises: [ex('lat_pulldown')] }] });
    expect(p.split).toBe('upper_lower');
  });
});

describe('fixed loads (WRK-40)', () => {
  it('counts and fills only empty loads of loadable exercises', () => {
    const list = [ex('hack_squat'), ex('lat_pulldown', 55), ex('push_up')];
    expect(missingLoads(list)).toBe(1);
    const filled = fillLoads(list, { hack_squat: 90, lat_pulldown: 40, push_up: 10 });
    expect(filled.map((e) => e.targetLoadKg)).toEqual([90, 55, null]);
    expect(missingLoads(filled)).toBe(0);
  });
});

describe('plannedFromSets (WRK-40)', () => {
  it('keeps the order trained, the working sets and the load used most', () => {
    const plan = plannedFromSets([
      log('leg_press', 5, 110, 12),
      log('hack_squat', 2, 95, 6),
      log('hack_squat', 1, 60, 12, { isWarmup: true }),
      log('hack_squat', 3, 90, 10),
      log('hack_squat', 4, 90, 7),
    ]);
    expect(plan.map((e) => [e.exerciseSlug, e.sortOrder, e.sets, e.targetLoadKg])).toEqual([
      ['hack_squat', 1, 3, 90],
      ['leg_press', 2, 1, 110],
    ]);
  });

  it('takes the reps done when every set is outside the usual range, and the heavier load on a tie', () => {
    const [e] = plannedFromSets([log('hack_squat', 1, 120, 3), log('hack_squat', 2, 130, 2)]);
    expect(e).toMatchObject({ repMin: 2, repMax: 3, targetLoadKg: 130 });
  });

  it('counts a one-arm set once and skips unknown exercises', () => {
    const plan = plannedFromSets([
      log('lat_pulldown', 1, 20, 10, { side: 'left' }),
      log('lat_pulldown', 1, 20, 10, { side: 'right' }),
      log('not_an_exercise', 2, 20, 10),
    ]);
    expect(plan).toHaveLength(1);
    expect(plan[0]!.sets).toBe(1);
  });
});
