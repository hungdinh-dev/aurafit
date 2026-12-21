import { canMoveExercise, firstMovableIndex, movePendingExercise } from '../sessionOrder';

// Board 6c: 0 and 1 done, 2 open (2 of 4 sets), 3–5 not started.
const ex = (key: string, done: number, total = 3) => ({
  key,
  sets: Array.from({ length: total }, (_, i) => ({ done: i < done })),
});
const LIST = [ex('a', 3), ex('b', 3), ex('c', 2, 4), ex('d', 0), ex('e', 0), ex('f', 0)];
const keys = (l: { key: string }[] | null) => l?.map((e) => e.key) ?? null;

describe('sessionOrder (6c)', () => {
  it('only the exercises after the started and open ones move', () => {
    expect(firstMovableIndex(LIST, 2)).toBe(3);
    expect([0, 1, 2, 3, 4, 5].map((i) => canMoveExercise(LIST, i, 2))).toEqual([false, false, false, true, true, true]);
  });

  it('the open exercise and the rest target stay locked even before any set', () => {
    const fresh = [ex('a', 0), ex('b', 0), ex('c', 0)];
    expect(firstMovableIndex(fresh, 0)).toBe(1);
    expect(firstMovableIndex(fresh, 0, 1)).toBe(2);
    expect(firstMovableIndex([], 0)).toBe(1);
  });

  it('a started exercise after the open one locks everything before it', () => {
    expect(firstMovableIndex([ex('a', 0), ex('b', 0), ex('c', 1), ex('d', 0)], 0)).toBe(3);
  });

  it('moves a pending exercise inside the movable part', () => {
    expect(keys(movePendingExercise(LIST, 5, 3, 2))).toEqual(['a', 'b', 'c', 'f', 'd', 'e']);
    expect(keys(movePendingExercise(LIST, 3, 5, 2))).toEqual(['a', 'b', 'c', 'e', 'f', 'd']);
  });

  it('clamps a drop above the movable part and ignores locked or no-op moves', () => {
    expect(keys(movePendingExercise(LIST, 5, 0, 2))).toEqual(['a', 'b', 'c', 'f', 'd', 'e']);
    expect(movePendingExercise(LIST, 2, 4, 2)).toBeNull();
    expect(movePendingExercise(LIST, 3, 1, 2)).toBeNull();
    expect(movePendingExercise(LIST, 4, 4, 2)).toBeNull();
    expect(movePendingExercise(LIST, 9, 3, 2)).toBeNull();
  });
});
