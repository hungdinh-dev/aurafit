import type { workout } from '@aurafit/core';

import type { DraftExercise, DraftSet } from '../sessionLogic';
import type { ActiveSession } from '../store';
import {
  bestsFromHistory,
  cleanNote,
  compareTotals,
  finishedFromActive,
  inputFromActive,
  inputFromSets,
  isComparable,
  mergeBests,
  previousComparable,
  setVolumeKg,
  summarizeSession,
  totalsOf,
  type SummaryInput,
} from '../summary';

const START = '2026-12-10T08:00:00.000Z';
const END = '2026-12-10T08:52:00.000Z';
const at = (min: number) => new Date(Date.parse(START) + min * 60_000).toISOString();

const log = (slug: string, loadKg: number | null, reps: number, min: number, extra: Partial<workout.SetLog> = {}): workout.SetLog => ({
  exerciseSlug: slug,
  sessionId: 's-1',
  loadKg,
  reps,
  rir: 2,
  completedAt: at(min),
  ...extra,
});

const BENCH = 'barbell_bench_press';
const LAT = 'lat_pulldown';

/** Bench 3/4 sets, lat pulldown 3/3 sets. */
const input: SummaryInput = {
  startedAt: START,
  endedAt: END,
  exercises: [
    { slug: BENCH, plannedSets: 4, sets: [log(BENCH, 60, 10, 5), log(BENCH, 62.5, 9, 9), log(BENCH, 62.5, 8, 13)] },
    { slug: LAT, plannedSets: 3, sets: [log(LAT, 50, 10, 25), log(LAT, 52.5, 9, 29), log(LAT, 52.5, 8, 33)] },
  ],
};

describe('setVolumeKg / totalsOf', () => {
  it('counts load × reps with the belt load, and nothing for warm-ups or bodyweight', () => {
    expect(setVolumeKg({ loadKg: 60, reps: 10 })).toBe(600);
    expect(setVolumeKg({ loadKg: null, addedLoadKg: 10, reps: 8 })).toBe(80);
    expect(setVolumeKg({ loadKg: 40, reps: 10, isWarmup: true })).toBe(0);
    expect(setVolumeKg({ loadKg: null, reps: 12 })).toBe(0);
  });

  it('sums work sets, reps and volume; duration only with an end time', () => {
    const sets = [{ loadKg: 50, reps: 10 }, { loadKg: 20, reps: 10, isWarmup: true }, { loadKg: null, reps: 8 }];
    expect(totalsOf(START, END, sets)).toEqual({ durationSec: 52 * 60, setsDone: 2, reps: 18, volumeKg: 500 });
    expect(totalsOf(START, null, sets).durationSec).toBeNull();
  });
});

describe('summarizeSession', () => {
  const previous = {
    [BENCH]: { est_1rm: 80, max_load: 62.5, max_reps: 12 },
    [LAT]: { max_load: 50, est_1rm: 70 },
  };
  const s = summarizeSession(input, previous);

  it('totals duration, sets done / planned, reps and volume', () => {
    expect(s.durationSec).toBe(52 * 60);
    expect(s.setsDone).toBe(6);
    expect(s.setsPlanned).toBe(7);
    expect(s.reps).toBe(54);
    expect(s.volumeKg).toBe(1662.5 + 1392.5);
  });

  it('lists the skipped sets per exercise', () => {
    expect(s.skipped).toEqual([{ slug: BENCH, sets: 1 }]);
    expect(s.skippedSets).toBe(1);
  });

  it('picks the best set by estimated 1RM (sets ≤ 10 reps)', () => {
    const bench = s.exercises.find((e) => e.slug === BENCH)!;
    expect(bench.best).toEqual({ loadKg: 62.5, addedLoadKg: null, reps: 9, oneRmKg: 81.25 });
    expect(bench.volumeKg).toBe(1662.5);
    expect(bench).toMatchObject({ setsDone: 3, setsPlanned: 4 });
  });

  it('finds PRs against earlier bests, the most important kind first', () => {
    const bench = s.exercises.find((e) => e.slug === BENCH)!;
    expect(bench.records.map((r) => r.kind)).toEqual(['est_1rm']);
    expect(bench.records[0]).toMatchObject({ value: 81.25, previous: 80 });
    const lat = s.exercises.find((e) => e.slug === LAT)!;
    expect(lat.records.map((r) => r.kind)).toEqual(['max_load']);
    expect(lat.records[0]).toMatchObject({ value: 52.5, previous: 50 });
    expect(s.prExercises.map((e) => e.slug)).toEqual([BENCH, LAT]);
  });

  it('leaves the plan unknown for a session without exercises', () => {
    const empty = summarizeSession({ startedAt: START, endedAt: END, exercises: [] });
    expect(empty).toMatchObject({ setsDone: 0, setsPlanned: null, skipped: [], muscles: [], prExercises: [] });
  });

  it('never celebrates a first-ever exercise (no earlier bests)', () => {
    expect(summarizeSession(input).prExercises).toEqual([]);
  });

  it('counts effective sets per muscle: primary 1, secondary ½, most first', () => {
    expect(s.muscles.slice(0, 2).map((m) => [m.muscle, m.sets, m.secondaryOnly])).toEqual([
      ['chest', 3, false],
      ['lats', 3, false],
    ]);
    const triceps = s.muscles.find((m) => m.muscle === 'triceps')!;
    expect(triceps).toEqual({ muscle: 'triceps', sets: 1.5, secondaryOnly: true });
    expect(s.heads.chest_middle).toBe(3);
  });

  it('leaves out sets far from failure (RIR ≥ 5) from the muscle volume only', () => {
    const easy = summarizeSession({
      startedAt: START,
      endedAt: END,
      exercises: [{ slug: BENCH, plannedSets: 1, sets: [log(BENCH, 40, 10, 5, { rir: 5 })] }],
    });
    expect(easy.setsDone).toBe(1);
    expect(easy.volumeKg).toBe(400);
    expect(easy.muscles).toEqual([]);
  });

  it('merges an exercise added twice and keeps the plan unknown for server sessions', () => {
    const twice = summarizeSession({
      startedAt: START,
      endedAt: END,
      exercises: [
        { slug: BENCH, plannedSets: 2, sets: [log(BENCH, 60, 10, 5)] },
        { slug: BENCH, plannedSets: 1, sets: [log(BENCH, 60, 8, 40)] },
      ],
    });
    expect(twice.exercises).toHaveLength(1);
    expect(twice.exercises[0]).toMatchObject({ setsDone: 2, setsPlanned: 3 });
    const server = summarizeSession(inputFromSets(START, END, input.exercises.flatMap((e) => e.sets)));
    expect(server.setsPlanned).toBeNull();
    expect(server.skipped).toEqual([]);
    expect(server.exercises.map((e) => e.slug)).toEqual([BENCH, LAT]);
  });
});

describe('history helpers', () => {
  it('derives bests per exercise from earlier sets (1RM only from sets ≤ 10 reps)', () => {
    expect(bestsFromHistory([log(BENCH, 60, 12, 0), log(BENCH, 70, 5, 1), log(LAT, null, 0, 2)])).toEqual({
      [BENCH]: { max_load: 70, est_1rm: 81.67, max_reps: 12 },
    });
  });

  it('merges bests keeping the highest value per kind', () => {
    expect(mergeBests({ a: { max_load: 70, max_reps: 10 } }, { a: { max_load: 72, est_1rm: 80 }, b: { max_reps: 5 } })).toEqual({
      a: { max_load: 72, max_reps: 10, est_1rm: 80 },
      b: { max_reps: 5 },
    });
  });

  it('compares with the latest earlier session of the same kind', () => {
    const current = { id: 'c', startedAt: START, plannedSessionId: 'p-week2', title: 'Upper A' };
    const list = [
      { id: 'old', startedAt: '2026-12-01T08:00:00.000Z', plannedSessionId: 'p-week1', title: 'Upper A' },
      { id: 'last', startedAt: '2026-12-07T08:00:00.000Z', plannedSessionId: 'p-week1b', title: 'Upper A' },
      { id: 'other', startedAt: '2026-12-09T08:00:00.000Z', plannedSessionId: 'p-x', title: 'Lower A' },
      { id: 'quick', startedAt: '2026-12-09T09:00:00.000Z', plannedSessionId: null, title: 'Upper A' },
      { id: 'later', startedAt: '2026-12-11T08:00:00.000Z', plannedSessionId: 'p-week3', title: 'Upper A' },
    ];
    expect(previousComparable(list, current)?.id).toBe('last');
    expect(previousComparable(list, { ...current, plannedSessionId: null, title: 'Quick' })?.id).toBe('quick');
    expect(isComparable(current, current)).toBe(false);
  });

  it('computes deltas versus the previous session', () => {
    const delta = compareTotals(
      { durationSec: 52 * 60, setsDone: 16, reps: 140, volumeKg: 6079 },
      { durationSec: 55 * 60, setsDone: 18, reps: 150, volumeKg: 5640 }
    );
    expect(delta).toEqual({ durationSec: -180, setsDone: -2, volumeKg: 439, volumePct: 7.8 });
    expect(compareTotals({ durationSec: null, setsDone: 1, reps: 5, volumeKg: 10 }, { durationSec: 60, setsDone: 1, reps: 5, volumeKg: 0 })).toMatchObject({
      durationSec: null,
      volumePct: null,
    });
  });
});

describe('sources', () => {
  const set = (done: boolean, loadKg: number, reps: number, completedAt: string | null): DraftSet => ({
    loadKg,
    reps,
    rir: null,
    done,
    completedAt,
    logId: null,
    addedLoadKg: null,
    side: 'both',
    bands: null,
  });
  const draft = (slug: string, sets: DraftSet[]): DraftExercise => ({
    key: `${slug}-k`,
    slug,
    mainSlug: slug,
    sets,
    repMin: 8,
    repMax: 10,
    targetRir: 2,
    restSec: 120,
    backupSlug: null,
    note: null,
  });
  const active: ActiveSession = {
    id: 'local-1',
    local: true,
    title: 'Upper A',
    startedAt: START,
    programId: null,
    plannedSessionId: null,
    rotationIndex: null,
    rotationCount: null,
    profileKind: 'gym',
    inventory: undefined,
    exercises: [draft(BENCH, [set(true, 60, 10, at(5)), set(false, 60, 10, null)])],
    currentIndex: 0,
    rpe: 7,
    note: '  left shoulder tired  ',
  };

  it('reviews the running session: every draft row is planned, only done sets count', () => {
    const s = summarizeSession(inputFromActive(active, END));
    expect(s).toMatchObject({ setsDone: 1, setsPlanned: 2, volumeKg: 600, skippedSets: 1 });
  });

  it('keeps a finished record with the reflection cleaned', () => {
    const f = finishedFromActive(active, END);
    expect(f).toMatchObject({ id: 'local-1', local: true, endedAt: END, rpe: 7, note: 'left shoulder tired', profileKind: 'gym' });
    expect(f.exercises).toEqual([{ slug: BENCH, plannedSets: 2, sets: [expect.objectContaining({ loadKg: 60, reps: 10, sessionId: 'local-1' })] }]);
  });

  it('cleans notes: trimmed, bounded, empty → null', () => {
    expect(cleanNote('   ')).toBeNull();
    expect(cleanNote(undefined)).toBeNull();
    expect(cleanNote('x'.repeat(600))).toHaveLength(500);
  });
});
