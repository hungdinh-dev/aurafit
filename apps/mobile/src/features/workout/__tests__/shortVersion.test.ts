import type { workout } from '@aurafit/core';

import { isShortOn, shortVersion } from '../train/shortVersion';

const planned = (exerciseSlug: string, sortOrder: number, sets = 3): workout.PlannedExercise => ({
  exerciseSlug, sortOrder, sets, repMin: 8, repMax: 12, targetRir: 2, restSec: 150, targetLoadKg: null, backupExerciseSlug: null, isExtra: false,
});
const PULL = ['lat_pulldown', 'seated_cable_row', 'face_pull', 'dumbbell_curl', 'hammer_curl', 'reverse_pec_deck'].map((slug, i) => planned(slug, i + 1));

describe('shortVersion (HLT-02)', () => {
  it('says how long it takes and how much of the session it drops', () => {
    const short = shortVersion(PULL)!;
    expect(short.exercises).toHaveLength(4);
    expect(short.minutes).toBeLessThanOrEqual(20);
    expect(short).toMatchObject({ leftOut: 2, keepsMain: true });
  });

  it('says so when a main lift had to go as well', () => {
    const compounds = ['barbell_bench_press', 'lat_pulldown', 'seated_cable_row', 'dumbbell_bench_press', 'leg_press'].map((slug, i) => planned(slug, i + 1));
    expect(shortVersion(compounds)).toMatchObject({ leftOut: 1, keepsMain: false });
  });

  it('is not offered for a session that is short anyway, or empty', () => {
    expect(shortVersion([planned('lat_pulldown', 1, 2), planned('dumbbell_curl', 2, 2)])).toBeNull();
    expect(shortVersion([])).toBeNull();
  });

  it('counts as chosen only for that day, and only while the session has a shorter version', () => {
    expect(isShortOn('2026-12-29', '2026-12-29', PULL)).toBe(true);
    expect(isShortOn('2026-12-28', '2026-12-29', PULL)).toBe(false);
    expect(isShortOn(null, '2026-12-29', PULL)).toBe(false);
    // Swapped for a short session since.
    expect(isShortOn('2026-12-29', '2026-12-29', [planned('lat_pulldown', 1, 2)])).toBe(false);
  });
});
