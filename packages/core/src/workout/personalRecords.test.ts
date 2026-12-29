import { buildPersonalRecords, type RecordSet } from './personalRecords';

let n = 0;
const set = (over: Partial<RecordSet>): RecordSet => ({
  id: `s${++n}`,
  sessionId: 'a',
  exerciseSlug: 'bench',
  loadKg: 60,
  reps: 8,
  completedAt: '2026-12-01T10:00:00Z',
  ...over,
});
const brief = (rows: ReturnType<typeof buildPersonalRecords>) => rows.map((r) => [r.kind, r.value, r.isFirst]);

describe('buildPersonalRecords (WRK-07)', () => {
  it('marks the first session as the starting point and later improvements as records', () => {
    const rows = buildPersonalRecords([
      set({ sessionId: 'b', completedAt: '2026-12-08T10:00:00Z', loadKg: 65, reps: 8 }),
      set({ sessionId: 'a', completedAt: '2026-12-01T10:00:00Z' }),
      set({ sessionId: 'c', completedAt: '2026-12-15T10:00:00Z', loadKg: 65, reps: 7 }),
    ]);
    expect(brief(rows)).toEqual([
      ['max_load', 60, true],
      ['est_1rm', 76, true],
      ['max_reps', 8, true],
      ['max_load', 65, false],
      ['est_1rm', 82.33, false],
    ]);
  });

  it('gives one record per session and kind: the best set of the day', () => {
    const rows = buildPersonalRecords([
      set({ id: 'first' }),
      set({ id: 'x1', sessionId: 'b', completedAt: '2026-12-08T10:00:00Z', loadKg: 62.5 }),
      set({ id: 'x2', sessionId: 'b', completedAt: '2026-12-08T10:05:00Z', loadKg: 65 }),
    ]).filter((r) => r.kind === 'max_load');
    expect(rows.map((r) => [r.setId, r.value])).toEqual([['first', 60], ['x2', 65]]);
  });

  it('keeps exercises apart and ignores warm-up sets', () => {
    const rows = buildPersonalRecords([
      set({}),
      set({ exerciseSlug: 'squat', loadKg: 100, reps: 5 }),
      set({ sessionId: 'b', completedAt: '2026-12-08T10:00:00Z', loadKg: 80, isWarmup: true }),
    ]);
    expect(rows.filter((r) => r.kind === 'max_load').map((r) => [r.exerciseSlug, r.value])).toEqual([['bench', 60], ['squat', 100]]);
  });

  it('handles bodyweight and timed exercises', () => {
    const rows = buildPersonalRecords([
      set({ exerciseSlug: 'pullup', loadKg: null, reps: 6 }),
      set({ exerciseSlug: 'pullup', loadKg: null, reps: 9, sessionId: 'b', completedAt: '2026-12-08T10:00:00Z' }),
      set({ exerciseSlug: 'plank', loadKg: null, reps: null, durationSec: 60 }),
      set({ exerciseSlug: 'plank', loadKg: null, reps: null, durationSec: 75, sessionId: 'b', completedAt: '2026-12-08T10:00:00Z' }),
    ]);
    expect(rows.filter((r) => !r.isFirst).map((r) => [r.exerciseSlug, r.kind, r.value])).toEqual([
      ['pullup', 'max_reps', 9],
      ['plank', 'max_time', 75],
    ]);
  });

  it('is empty without sets', () => {
    expect(buildPersonalRecords([])).toEqual([]);
  });
});
