import type { PlannedExercise } from './backup';
import { requireExercise } from './catalog/exercises';
import { generateProgram } from './generator';
import { SHORT_SESSION_MIN, shortSession } from './shortSession';
import type { EquipmentCode } from './types';

const planned = (exerciseSlug: string, sortOrder: number, over: Partial<PlannedExercise> = {}): PlannedExercise => ({
  exerciseSlug, sortOrder, sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSec: 150, targetLoadKg: null, backupExerciseSlug: null, isExtra: false, ...over,
});
const slugs = (exercises: readonly PlannedExercise[]) => exercises.map((e) => e.exerciseSlug);

const PULL_AND_PUSH = [
  planned('face_pull', 1, { restSec: 75 }),
  planned('lat_pulldown', 2, { targetLoadKg: 50 }),
  planned('dumbbell_bench_press', 3),
  planned('dumbbell_curl', 4, { restSec: 45 }),
  planned('seated_cable_row', 5),
];

describe('shortSession (WRK-03)', () => {
  it('compound lifts first, two sets each, shorter rest', () => {
    const short = shortSession(PULL_AND_PUSH);
    expect(slugs(short.exercises)).toEqual(['lat_pulldown', 'dumbbell_bench_press', 'seated_cable_row', 'face_pull']);
    expect(short.exercises.map((e) => e.sortOrder)).toEqual([1, 2, 3, 4]);
    expect(short.exercises.every((e) => e.sets === 2)).toBe(true);
    expect(short.exercises.map((e) => e.restSec)).toEqual([90, 90, 90, 60]);
    expect(short.leftOut).toEqual(['dumbbell_curl']);
    // 3 min warm-up + 3 × (80 + 90) s + (80 + 60) s + 3 changes of 45 s.
    expect(short.minutes).toBe(16);
  });

  it('keeps the load, the reps and the effort', () => {
    const [first] = shortSession(PULL_AND_PUSH).exercises;
    expect(first).toEqual({ ...PULL_AND_PUSH[1], sortOrder: 1, sets: 2, restSec: 90 });
  });

  it('never more sets or rest than planned', () => {
    const short = shortSession([planned('lat_pulldown', 1, { sets: 1, restSec: 60 }), planned('dumbbell_curl', 2, { sets: 2, restSec: 30 })]);
    expect(short.exercises.map((e) => [e.sets, e.restSec])).toEqual([[1, 60], [2, 30]]);
  });

  it('follows the order of the plan, not of the list, and leaves the list as it is', () => {
    const shuffled = [...PULL_AND_PUSH].reverse();
    const copy = shuffled.map((e) => ({ ...e }));
    expect(shortSession(shuffled)).toEqual(shortSession(PULL_AND_PUSH));
    expect(shuffled).toEqual(copy);
  });

  it('less time, fewer exercises; two are always there', () => {
    expect(slugs(shortSession(PULL_AND_PUSH, 14).exercises)).toHaveLength(3);
    const ten = shortSession(PULL_AND_PUSH, 10);
    expect(slugs(ten.exercises)).toEqual(['lat_pulldown', 'dumbbell_bench_press']);
    expect(ten).toMatchObject({ minutes: 9, leftOut: ['face_pull', 'dumbbell_curl', 'seated_cable_row'] });
    expect(shortSession(PULL_AND_PUSH, 5).exercises).toHaveLength(2);
    expect(shortSession(PULL_AND_PUSH, 90).exercises).toHaveLength(4); // still a short session
  });

  it('extras and exercises that are not in the library are not part of it', () => {
    const short = shortSession([planned('lat_pulldown', 1), planned('barbell_row', 2, { isExtra: true }), planned('no_such_exercise', 3), planned('dumbbell_curl', 4)]);
    expect(slugs(short.exercises)).toEqual(['lat_pulldown', 'dumbbell_curl']);
    expect(short.leftOut).toEqual([]);
  });

  it('a plan with one exercise or none', () => {
    expect(shortSession([planned('plank', 1)])).toMatchObject({ exercises: [{ exerciseSlug: 'plank', sets: 2 }], leftOut: [] });
    expect(shortSession([])).toEqual({ exercises: [], minutes: 0, leftOut: [] });
  });

  it('fits every program we generate', () => {
    const gym: EquipmentCode[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith_machine', 'bodyweight', 'pullup_bar', 'band', 'kettlebell'];
    for (const availableEquipment of [gym, ['dumbbell', 'band'], ['bodyweight', 'pullup_bar']] as EquipmentCode[][]) {
      for (const daysPerWeek of [2, 3, 4, 5, 6]) {
        const program = generateProgram({ goal: 'gain_muscle', level: 'intermediate', daysPerWeek, availableEquipment });
        for (const session of program.weeks.flatMap((w) => w.sessions)) {
          const short = shortSession(session.exercises);
          const regular = session.exercises.filter((e) => !e.isExtra);
          expect(short.minutes).toBeLessThanOrEqual(SHORT_SESSION_MIN);
          expect(short.exercises.length).toBe(Math.min(4, regular.length));
          expect([...slugs(short.exercises), ...short.leftOut].sort()).toEqual(slugs(regular).sort());
          const kinds = short.exercises.map((e) => requireExercise(e.exerciseSlug).mechanic);
          expect([...kinds].sort()).toEqual(kinds); // "compound" before "isolation"
        }
      }
    }
  });
});
