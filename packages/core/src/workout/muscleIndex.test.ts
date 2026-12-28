import { compareStatus, mainPart, muscleStrength } from './muscleIndex';
import type { SetLog } from './types';

const TZ = 'Asia/Ho_Chi_Minh';
const RANGE = { from: '2026-10-01', to: '2026-11-30' };
const set = (slug: string, date: string, loadKg: number | null, reps: number): SetLog => ({
  exerciseSlug: slug,
  sessionId: date,
  loadKg,
  reps,
  completedAt: `${date}T10:00:00Z`,
});

describe('muscleStrength', () => {
  const sets = [
    set('barbell_bench_press', '2026-11-02', 60, 5),
    set('barbell_bench_press', '2026-11-05', 66, 5),
    // Joins while the bench is at +10 %: no jump on that day.
    set('incline_dumbbell_press', '2026-11-09', 20, 5),
    set('barbell_bench_press', '2026-11-12', 72, 5),
    set('incline_dumbbell_press', '2026-11-12', 20, 5),
    set('push_up', '2026-11-02', null, 10),
    set('push_up', '2026-11-12', null, 30),
    set('machine_chest_press', '2026-11-12', 40, 8),
  ];
  const chest = muscleStrength(sets, 'chest', null, RANGE, TZ);

  it('compares every exercise with itself and takes the mean', () => {
    expect(chest.points).toEqual([
      { date: '2026-11-02', pct: 0 },
      { date: '2026-11-05', pct: 10 },
      { date: '2026-11-09', pct: 10 },
      { date: '2026-11-12', pct: 15 },
    ]);
    expect(chest.deltaPct).toBe(15);
  });

  it('keeps push-ups and one-day exercises out of the percentage, with the reason', () => {
    const status = Object.fromEntries(chest.exercises.map((e) => [e.slug, e.status]));
    expect(status).toEqual({
      barbell_bench_press: 'used',
      incline_dumbbell_press: 'used',
      push_up: 'unloaded',
      machine_chest_press: 'one_day',
    });
    expect(chest.usedCount).toBe(2);
  });

  it('marks loaded exercises whose sets are too long for a 1RM on all but one day', () => {
    const r = muscleStrength(
      [set('reverse_pec_deck', '2026-11-02', 20, 15), set('reverse_pec_deck', '2026-11-05', 25, 10)],
      'rear_delts',
      null,
      RANGE,
      TZ,
    );
    expect(compareStatus(r.exercises[0]!)).toBe('high_reps');
    expect(r.deltaPct).toBeNull();
  });

  it('shows one part of the chest: its exercises, its sets', () => {
    expect(mainPart('incline_dumbbell_press')).toBe('chest_upper');
    expect(mainPart('barbell_row')).toBeNull();
    const upper = muscleStrength(sets, 'chest', 'chest_upper', RANGE, TZ);
    expect(upper.exercises.map((e) => e.slug)).toEqual(['incline_dumbbell_press']);
    expect(upper.assisting.map((e) => e.slug)).toContain('barbell_bench_press');
    expect(upper.weeks[0]!.sets).toBeLessThan(chest.weeks[0]!.sets);
  });

  it('counts whole weeks from the first trained one, assisting work as half a set', () => {
    const triceps = muscleStrength(sets, 'triceps', null, { from: '2026-10-01', to: '2026-11-18' }, TZ);
    expect(triceps.weeks.map((w) => w.week)).toEqual(['2026-11-02', '2026-11-09', '2026-11-16']);
    expect(triceps.weeks[0]!.sets).toBe(1.5);
    expect(triceps.weeks[2]!.sets).toBe(0);
    expect(triceps.exercises).toEqual([]);
  });

  it('is empty for a muscle that was never trained', () => {
    expect(muscleStrength(sets, 'calves', null, RANGE, TZ)).toMatchObject({ points: [], deltaPct: null, weeks: [], exercises: [] });
  });
});
