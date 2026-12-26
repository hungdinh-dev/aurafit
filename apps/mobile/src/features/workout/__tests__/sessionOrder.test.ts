import { canMoveExercise, firstMovableIndex, movePendingExercise } from '../sessionOrder';

// Board 6c: 0 and 1 done, 2 open (2 of 4 sets), 3–5 not started.
const ex = (key: string, done: number, total = 3) => ({
  key,
  sets: Array.from({ length: total }, (_, i) => ({ done: i < done })),
});
const LIST = [ex('a', 3), ex('b', 3), ex('c', 2, 4), ex('d', 0), ex('e', 0), ex('f', 0)];
const FRESH = [ex('a', 0), ex('b', 0), ex('c', 0)];
const move = (...args: Parameters<typeof movePendingExercise>) => {
  const r = movePendingExercise(...args);
  return r && { keys: r.exercises.map((e) => e.key).join(''), current: r.currentIndex, rest: r.restIndex };
};

describe('sessionOrder (6c)', () => {
  it('every exercise without a logged set moves', () => {
    expect(firstMovableIndex(LIST)).toBe(3);
    expect(LIST.map((_, i) => canMoveExercise(LIST, i))).toEqual([false, false, false, true, true, true]);
    expect(FRESH.map((_, i) => canMoveExercise(FRESH, i))).toEqual([true, true, true]);
    expect(canMoveExercise(LIST, 9)).toBe(false);
  });

  it('before any set an exercise can go first, and it becomes the open one', () => {
    expect(move(FRESH, 1, 0, 0)).toEqual({ keys: 'bac', current: 0, rest: null });
    expect(move(FRESH, 0, 2, 0)).toEqual({ keys: 'bca', current: 0, rest: null });
  });

  it('an exercise opened further down stays open and does not lock the ones above', () => {
    expect(move(FRESH, 1, 0, 2)).toEqual({ keys: 'bac', current: 2, rest: null });
    expect(move(FRESH, 2, 0, 2)).toEqual({ keys: 'cab', current: 0, rest: null });
  });

  it('moves a pending exercise after the started ones; the open one is unchanged', () => {
    expect(move(LIST, 5, 3, 2)).toEqual({ keys: 'abcfde', current: 2, rest: null });
    expect(move(LIST, 5, 0, 2)).toEqual({ keys: 'abcfde', current: 2, rest: null });
    expect(move(LIST, 3, 5, 2)).toEqual({ keys: 'abcefd', current: 2, rest: null });
  });

  it('while resting before the next exercise, the one dragged first is the next', () => {
    const list = [ex('a', 3), ex('b', 0), ex('c', 0)];
    expect(move(list, 2, 1, 1, 1)).toEqual({ keys: 'acb', current: 1, rest: 1 });
  });

  it('an exercise done out of order keeps its open card and rest target when others pass it', () => {
    const list = [ex('a', 0), ex('b', 0), ex('c', 1), ex('d', 0)];
    expect(move(list, 3, 0, 2, 2)).toEqual({ keys: 'dabc', current: 3, rest: 3 });
    expect(move(list, 0, 3, 2, 2)).toEqual({ keys: 'bcda', current: 1, rest: 1 });
  });

  it('ignores started exercises and moves that change nothing', () => {
    expect(move(LIST, 2, 4, 2)).toBeNull();
    expect(move(LIST, 3, 1, 2)).toBeNull();
    expect(move(LIST, 4, 4, 2)).toBeNull();
    expect(move(LIST, 9, 3, 2)).toBeNull();
  });
});
