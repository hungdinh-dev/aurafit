import type { SetLog } from './types';
import { weekLoads } from './weekLoads';

const WEEK = '2026-12-21'; // Monday
let clock = 0;
const day = (date: string, slug: string, ...list: [number | null, number | null][]): SetLog[] =>
  list.map(([loadKg, reps], i) => ({
    exerciseSlug: slug,
    sessionId: date,
    setNo: i + 1,
    loadKg,
    reps,
    completedAt: new Date(Date.parse(`${date}T10:00:00Z`) + clock++ * 1000).toISOString(),
  }));
const run = (sets: SetLog[]) =>
  weekLoads({ week: WEEK, sets, sessions: [...new Set(sets.map((s) => s.sessionId!))].map((date) => ({ id: date, date })) });

describe('weekLoads', () => {
  it('compares the heaviest set with the last day before the week, not with the best ever', () => {
    const { changes, fresh } = run([
      ...day('2026-12-04', 'hack_squat', [100, 5]),
      ...day('2026-12-18', 'hack_squat', [70, 12], [70, 13], [50, 13]),
      ...day('2026-12-25', 'hack_squat', [95, 6], [90, 10]),
    ]);
    expect(fresh).toEqual([]);
    expect(changes).toEqual([
      { slug: 'hack_squat', now: { metric: 'load', value: 95, reps: 6 }, before: { metric: 'load', value: 70, reps: 13 }, delta: 25 },
    ]);
  });

  it('takes the heaviest set of the whole week when an exercise was trained twice', () => {
    const { changes } = run([
      ...day('2026-12-16', 'lat_pulldown', [55, 8]),
      ...day('2026-12-21', 'lat_pulldown', [55, 12]),
      ...day('2026-12-26', 'lat_pulldown', [55, 15], [60, 7]),
    ]);
    expect(changes[0]).toMatchObject({ now: { value: 60, reps: 7 }, before: { value: 55, reps: 8 }, delta: 5 });
  });

  it('lists up, unchanged, then down', () => {
    const { changes } = run([
      ...day('2026-12-16', 'lat_pulldown', [55, 8]),
      ...day('2026-12-16', 'leg_press', [100, 8]),
      ...day('2026-12-16', 'hack_squat', [70, 8]),
      ...day('2026-12-16', 'pec_deck_fly', [35, 10]),
      ...day('2026-12-22', 'leg_press', [80, 8]),
      ...day('2026-12-22', 'pec_deck_fly', [35, 10]),
      ...day('2026-12-22', 'lat_pulldown', [57.5, 8]),
      ...day('2026-12-22', 'hack_squat', [95, 6]),
    ]);
    expect(changes.map((c) => [c.slug, c.delta])).toEqual([
      ['hack_squat', 25],
      ['lat_pulldown', 2.5],
      ['pec_deck_fly', 0],
      ['leg_press', -20],
    ]);
  });

  it('calls an exercise new only when nothing was logged before the week, in training order', () => {
    const { changes, fresh } = run([
      ...day('2025-01-05', 'leg_press', [60, 10]),
      ...day('2026-12-22', 'rope_pushdown', [35, 6], [35, 11]),
      ...day('2026-12-21', 'seated_cable_row', [45, 12]),
      ...day('2026-12-23', 'leg_press', [80, 8]),
      ...day('2026-12-28', 'machine_row', [40, 7]),
    ]);
    expect(fresh).toEqual([
      { slug: 'seated_cable_row', now: { metric: 'load', value: 45, reps: 12 } },
      { slug: 'rope_pushdown', now: { metric: 'load', value: 35, reps: 11 } },
    ]);
    expect(changes.map((c) => c.slug)).toEqual(['leg_press']);
  });

  it('compares reps or seconds without weight', () => {
    const plank = (date: string, sec: number): SetLog[] => day(date, 'plank', [null, null]).map((s) => ({ ...s, durationSec: sec }));
    const { changes } = run([
      ...day('2026-12-16', 'push_up', [null, 12]),
      ...plank('2026-12-16', 60),
      ...day('2026-12-22', 'push_up', [0, 15]),
      ...plank('2026-12-22', 45),
    ]);
    expect(changes).toEqual([
      { slug: 'push_up', now: { metric: 'reps', value: 15, reps: null }, before: { metric: 'reps', value: 12, reps: null }, delta: 3 },
      { slug: 'plank', now: { metric: 'time', value: 45, reps: null }, before: { metric: 'time', value: 60, reps: null }, delta: -15 },
    ]);
  });

  it('gives no difference when the earlier days have no weight at all', () => {
    const { changes, fresh } = run([...day('2026-12-16', 'push_up', [null, 12]), ...day('2026-12-22', 'push_up', [10, 8])]);
    expect(fresh).toEqual([]);
    expect(changes[0]).toMatchObject({ now: { metric: 'load', value: 10 }, before: null, delta: null });
  });

  it('ignores warm-ups and sets of sessions that are not given', () => {
    const warm = day('2026-12-22', 'hack_squat', [120, 1]).map((s) => ({ ...s, isWarmup: true }));
    const sets = [...day('2026-12-18', 'hack_squat', [70, 8]), ...warm, ...day('2026-12-22', 'hack_squat', [80, 8])];
    expect(run(sets).changes[0]?.now.value).toBe(80);
    expect(weekLoads({ week: WEEK, sets, sessions: [{ id: '2026-12-22', date: '2026-12-22' }] }).changes).toEqual([]);
  });
});
