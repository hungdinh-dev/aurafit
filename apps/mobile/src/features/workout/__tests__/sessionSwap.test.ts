import type { workout } from '@aurafit/core';

import { setsKey, swapInFinished, swapProblem } from '../sessionSwap';
import type { FinishedSession } from '../store';

const set = (exerciseSlug: string, setNo: number): workout.SetLog =>
  ({ exerciseSlug, setNo, loadKg: 50, reps: 7, completedAt: `2026-12-22T11:5${setNo}:00Z` }) as workout.SetLog;

const session = {
  id: 's',
  exercises: [
    { slug: 'incline_barbell_bench_press', plannedSets: 3, sets: [set('incline_barbell_bench_press', 1), set('incline_barbell_bench_press', 2)] },
    { slug: 'pec_deck_fly', plannedSets: 1, sets: [set('pec_deck_fly', 1)] },
  ],
} as unknown as FinishedSession;

describe('change the exercise of a saved workout (WRK-39)', () => {
  it('moves only the chosen exercise and keeps load, reps and order', () => {
    const next = swapInFinished(session, 'incline_barbell_bench_press', 'smith_machine_incline_bench_press');
    expect(next.exercises.map((e) => e.slug)).toEqual(['smith_machine_incline_bench_press', 'pec_deck_fly']);
    expect(next.exercises[0]!.sets).toEqual(
      session.exercises[0]!.sets.map((s) => ({ ...s, exerciseSlug: 'smith_machine_incline_bench_press' }))
    );
    expect(next.exercises[1]).toBe(session.exercises[1]);
  });

  it('refuses the same exercise, one already in the workout and another measure', () => {
    const inSession = ['incline_barbell_bench_press', 'pec_deck_fly'];
    expect(swapProblem('incline_barbell_bench_press', 'smith_machine_incline_bench_press', inSession)).toBeNull();
    expect(swapProblem('incline_barbell_bench_press', 'incline_barbell_bench_press', inSession)).toBe('same');
    expect(swapProblem('incline_barbell_bench_press', 'pec_deck_fly', inSession)).toBe('inSession');
    expect(swapProblem('incline_barbell_bench_press', 'plank', inSession)).toBe('measure');
  });

  it('tells a changed server copy from the device copy', () => {
    const sets = session.exercises.flatMap((e) => e.sets);
    expect(setsKey(sets)).toBe(setsKey([...sets].reverse()));
    const next = swapInFinished(session, 'incline_barbell_bench_press', 'smith_machine_incline_bench_press');
    expect(setsKey(next.exercises.flatMap((e) => e.sets))).not.toBe(setsKey(sets));
  });
});
