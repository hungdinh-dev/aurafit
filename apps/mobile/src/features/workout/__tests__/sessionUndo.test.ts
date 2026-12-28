import { addSet, draftForExercise, patchSet, removeLastSet } from '../sessionLogic';
import { withExerciseBack, withSetBack, withoutExercise } from '../sessionUndo';

const ex = (key: string) => ({ key });
const keys = (l: readonly { key: string }[]) => l.map((e) => e.key).join('');
const list = [ex('a'), ex('b'), ex('c'), ex('d')];

describe('withoutExercise', () => {
  it('removes the exercise and opens the one before it', () => {
    const next = withoutExercise(list, 2);
    expect(keys(next.exercises)).toBe('abd');
    expect(next.currentIndex).toBe(1);
    expect(withoutExercise(list, 0).currentIndex).toBe(0);
  });

  it('keeps the rest timer on its exercise', () => {
    expect(withoutExercise(list, 1, 3).restIndex).toBe(2);
    expect(withoutExercise(list, 2, 0).restIndex).toBe(0);
    // The exercise the rest led to is gone: the next in line takes over.
    expect(withoutExercise(list, 1, 1).restIndex).toBe(1);
    expect(withoutExercise(list, 3, 3).restIndex).toBe(2);
    expect(withoutExercise([ex('a')], 0, 0).restIndex).toBeNull();
  });
});

describe('withExerciseBack', () => {
  it('puts it back at its place, open', () => {
    for (const i of [0, 1, 2, 3]) {
      const removed = withoutExercise(list, i);
      const back = withExerciseBack(removed.exercises, list[i]!, i)!;
      expect(keys(back.exercises)).toBe('abcd');
      expect(back.currentIndex).toBe(i);
    }
  });

  it('restores the only exercise of a session', () => {
    expect(withExerciseBack([], ex('a'), 0)).toEqual({ exercises: [ex('a')], currentIndex: 0, restIndex: null });
  });

  it('fits a list that got shorter, and moves the rest target along', () => {
    expect(keys(withExerciseBack([ex('a')], ex('d'), 3)!.exercises)).toBe('ad');
    expect(withExerciseBack([ex('a'), ex('c')], ex('b'), 1, 1)!.restIndex).toBe(2);
    expect(withExerciseBack([ex('a'), ex('c')], ex('b'), 1, 0)!.restIndex).toBe(0);
  });

  it('does nothing when the exercise is already there', () => {
    expect(withExerciseBack(list, ex('b'), 1)).toBeNull();
  });
});

describe('withSetBack', () => {
  it('brings the last set back with its own load and reps', () => {
    let before = addSet(draftForExercise('barbell_bench_press'));
    before = patchSet(before, before.sets.length - 1, { loadKg: 42.5, reps: 6 });
    const last = before.sets[before.sets.length - 1]!;
    const shorter = removeLastSet(before);
    expect(shorter.sets).toHaveLength(before.sets.length - 1);
    expect(withSetBack(shorter, last)).toEqual(before);
  });
});
