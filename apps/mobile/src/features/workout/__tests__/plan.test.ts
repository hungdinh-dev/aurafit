import { workout } from '@aurafit/core';

import type { ActiveProgram, PlanSession } from '../api';
import { EXERCISE_NAMES_EN } from '../exerciseNamesEn';
import { countBy, exercisesInGroup, filterExercises, musclesOfGroup, normalizeSearch, searchExercises, viewForMuscles } from '../library';
import { pickTodaySession, programWeek, sampleSession, trainingLoad, weekStrip } from '../plan';

const session = (id: string, weekNo: number, dayOfWeek: number | null, rotationIndex: number): PlanSession => ({
  id,
  weekNo,
  dayOfWeek,
  name: `S${rotationIndex}`,
  isDeload: false,
  rotationIndex,
  exercises: [],
  startTime: null,
  remindBeforeMin: null,
});

const weekdayProgram: ActiveProgram = {
  id: 'p',
  split: 'full_body',
  daysPerWeek: 3,
  totalWeeks: 8,
  startedOn: '2026-11-09', // Monday
  scheduleMode: 'weekday',
  nextRotationIndex: 0,
  sessions: [session('a', 1, 1, 0), session('b', 1, 3, 1), session('c', 1, 5, 0), session('d', 2, 1, 1)],
};

describe('programWeek', () => {
  it('counts weeks from the start and clamps to the program length', () => {
    expect(programWeek('2026-11-09', '2026-11-13', 8)).toBe(1);
    expect(programWeek('2026-11-09', '2026-11-16', 8)).toBe(2);
    expect(programWeek('2026-11-09', '2027-06-01', 8)).toBe(8);
  });
});

describe('pickTodaySession', () => {
  it('picks the session of today in weekday mode', () => {
    const pick = pickTodaySession(weekdayProgram, '2026-11-13', []); // Friday
    expect(pick.session?.id).toBe('c');
    expect(pick.isScheduledDay).toBe(true);
  });

  it('returns a rest day and a next session when nothing is scheduled', () => {
    const pick = pickTodaySession(weekdayProgram, '2026-11-12', []); // Thursday
    expect(pick.session).toBeNull();
    expect(pick.next?.id).toBe('c');
  });

  it('follows the rotation pointer in rotation mode', () => {
    const rotation: ActiveProgram = { ...weekdayProgram, scheduleMode: 'rotation', nextRotationIndex: 1 };
    const pick = pickTodaySession(rotation, '2026-11-13', []);
    expect(pick.session?.rotationIndex).toBe(1);
  });
});

describe('weekStrip', () => {
  it('marks done days and today', () => {
    const strip = weekStrip(weekdayProgram, '2026-11-13', [
      { id: 'w', localDate: '2026-11-09', status: 'completed', plannedSessionId: 'a', setCount: 3 },
    ]);
    expect(strip).toHaveLength(7);
    expect(strip[0]).toMatchObject({ status: 'done', name: 'S0' });
    expect(strip[4]!.status).toBe('today');
    expect(strip[2]!.status).toBe('planned');
    expect(strip[1]!.status).toBe('rest');
  });
});

describe('sampleSession', () => {
  it('uses bodyweight-only exercises without equipment', () => {
    const s = sampleSession(['bodyweight']);
    expect(s.templateSlug).toBe('calisthenics_levels');
    expect(s.exercises.length).toBeGreaterThan(0);
    for (const e of s.exercises) expect(workout.requireExercise(e.exerciseSlug).equipment).toBe('bodyweight');
  });
});

describe('trainingLoad', () => {
  it('counts hard sets of the last 3 days and a 3-day baseline', () => {
    const now = Date.parse('2026-11-13T12:00:00Z');
    const at = (h: number) => new Date(now - h * 3_600_000).toISOString();
    const sets: workout.SetLog[] = [
      { exerciseSlug: 'push_up', loadKg: null, reps: 10, completedAt: at(10) },
      { exerciseSlug: 'push_up', loadKg: null, reps: 10, completedAt: at(20), isWarmup: true },
      { exerciseSlug: 'push_up', loadKg: null, reps: 10, completedAt: at(100) },
    ];
    const load = trainingLoad(sets, now);
    expect(load.last3).toBe(1);
    expect(load.baseline).toBeCloseTo(3 / 11);
  });
});

describe('library filter', () => {
  it('normalises Vietnamese accents', () => {
    expect(normalizeSearch('Đẩy Ngực')).toBe('day nguc');
  });

  it('filters by group, then equipment, plus search', () => {
    const name = (slug: string) => (slug === 'barbell_bench_press' ? 'Đẩy ngực ngang tạ đòn' : slug);
    const f = { query: '', favorites: [] as string[] };
    const chest = filterExercises({ ...f, group: 'chest', equipment: 'all' }, name);
    expect(chest.length).toBeGreaterThan(10);
    expect(chest.every((e) => e.groupCode === 'chest')).toBe(true);
    const chestBarbell = filterExercises({ ...f, group: 'chest', equipment: 'barbell' }, name);
    expect(chestBarbell.map((e) => e.slug)).toContain('barbell_bench_press');
    expect(chestBarbell.every((e) => e.groupCode === 'chest' && e.equipment === 'barbell')).toBe(true);
    const kettlebell = filterExercises({ ...f, group: 'all', equipment: 'kettlebell' }, name).map((e) => e.slug);
    expect(kettlebell).toEqual(expect.arrayContaining(['kettlebell_swing', 'goblet_squat']));
    // Search ignores the group but keeps the equipment filter.
    expect(filterExercises({ ...f, group: 'legs', equipment: 'all', query: 'day nguc ngang' }, name)[0]?.slug).toBe(
      'barbell_bench_press',
    );
    expect(filterExercises({ ...f, group: 'legs', equipment: 'cable', query: 'day nguc ngang' }, name)).toHaveLength(0);
  });

  it('finds the words in any order, the exact phrase first', () => {
    const name = (slug: string) => EXERCISE_NAMES_EN[slug] ?? slug;
    const find = (q: string) => searchExercises(q, name).map((e) => e.slug);
    for (const q of ['smith incline', 'incline smith', 'Incline bench smith-machine']) {
      expect(find(q)).toContain('smith_machine_incline_bench_press');
      expect(find(q)).not.toContain('incline_barbell_bench_press');
    }
    // "barbell" is not in the Smith name: the exercises with the most words are listed.
    expect(find('smith incline barbell')).toEqual(expect.arrayContaining(['smith_machine_incline_bench_press', 'incline_barbell_bench_press']));
    expect(find('bench press')[0]).toMatch(/bench_press/);
    expect(find('zzz')).toEqual([]);
    expect(find('   ')).toEqual([]);
  });

  it('lists favourites newest first and counts equipment within the group', () => {
    const favorites = ['plank', 'barbell_bench_press', 'unknown_slug'];
    expect(exercisesInGroup('favorites', favorites).map((e) => e.slug)).toEqual(['plank', 'barbell_bench_press']);
    const counts = countBy('equipment', exercisesInGroup('chest', []));
    expect(counts.barbell).toBeGreaterThan(0);
    expect(counts.pullup_bar).toBeUndefined();
  });

  it('picks the figure side for a group', () => {
    expect(viewForMuscles(musclesOfGroup('chest'))).toBe('front');
    expect(viewForMuscles(musclesOfGroup('back'))).toBe('back');
    expect(viewForMuscles(musclesOfGroup('glutes'))).toBe('back');
  });
});
