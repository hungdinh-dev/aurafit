import { health } from '@aurafit/core';

import { approxKcal, cyclingBand, estimateSource } from '../cardioEstimate';

// Design example: 73.6 kg, BMR 1,676.
const BODY = { weightKg: 73.6, bmrKcal: 1676, restHr: 62, hrMax: 188 };
const energy = (s: Parameters<typeof health.cardioSessionEnergy>[0]) => health.cardioSessionEnergy(s, BODY)!;
const base = { kcalKind: 'active' as const, avgHr: null, restHr: 62 };

describe('cyclingBand', () => {
  it('names the 2024 band a speed falls in, with whole km/h bounds', () => {
    expect(cyclingBand(15)).toMatchObject({ index: 0, fromKmh: null, toKmh: 16, met: 4 });
    expect(cyclingBand(17.1)).toMatchObject({ index: 1, fromKmh: 16, toKmh: 19, met: 6.8 });
    expect(cyclingBand(20)).toMatchObject({ fromKmh: 19, toKmh: 22, met: 8 });
    expect(cyclingBand(24)).toMatchObject({ fromKmh: 22, toKmh: 26, met: 10 });
    expect(cyclingBand(28)).toMatchObject({ fromKmh: 26, toKmh: 31, met: 12 });
    expect(cyclingBand(35)).toMatchObject({ fromKmh: 31, toKmh: null, met: 15.8 });
  });

  it('agrees with the MET the core uses and refuses implausible speeds', () => {
    for (const v of [10, 16, 19.29, 19.3, 22.5, 30, 59]) expect(cyclingBand(v)?.met).toBe(health.speedMet('cycle', v));
    expect(cyclingBand(61)).toBeNull();
    expect(cyclingBand(0)).toBeNull();
    expect(cyclingBand(null)).toBeNull();
  });
});

describe('estimateSource', () => {
  it('cycling 10 km in 35 min: speed 17.1 km/h, band 16–19 (design CardioLog)', () => {
    const e = energy({ activity: 'cycle', durationMin: 35, distanceM: 10_000 });
    expect(e.method).toBe('speed');
    const s = estimateSource(e, { ...base, activity: 'cycle', durationMin: 35, distanceM: 10_000 });
    expect(s.kind).toBe('speedCycle');
    if (s.kind !== 'speedCycle') return;
    expect(s.speedKmh).toBeCloseTo(17.14, 1);
    expect(s.band).toMatchObject({ fromKmh: 16, toKmh: 19 });
  });

  it('running uses the pace', () => {
    const e = energy({ activity: 'run', durationMin: 30, distanceM: 5000 });
    expect(estimateSource(e, { ...base, activity: 'run', durationMin: 30, distanceM: 5000 })).toEqual({ kind: 'speedPace', paceMinPerKm: 6 });
  });

  it('heart rate when there is no usable speed', () => {
    const e = energy({ activity: 'swim', durationMin: 30, avgHr: 135 });
    expect(estimateSource(e, { ...base, activity: 'swim', durationMin: 30, distanceM: null, avgHr: 135 })).toEqual({
      kind: 'hr',
      avgHr: 135,
      restHr: 62,
      hrMax: 188,
    });
  });

  it('the MET table says why: no distance, or a speed outside the equation', () => {
    const noDist = energy({ activity: 'cycle', durationMin: 35 });
    expect(estimateSource(noDist, { ...base, activity: 'cycle', durationMin: 35, distanceM: null })).toEqual({
      kind: 'table',
      activity: 'cycle',
      met: 7.5,
      noDistance: true,
      speedOutOfRange: false,
    });
    const slowRun = energy({ activity: 'run', durationMin: 60, distanceM: 3000 }); // 3 km/h: not running
    expect(estimateSource(slowRun, { ...base, activity: 'run', durationMin: 60, distanceM: 3000 })).toMatchObject({
      kind: 'table',
      noDistance: false,
      speedOutOfRange: true,
    });
    const hiit = energy({ activity: 'hiit', durationMin: 25 });
    expect(estimateSource(hiit, { ...base, activity: 'hiit', durationMin: 25, distanceM: null })).toMatchObject({
      kind: 'table',
      noDistance: false,
      speedOutOfRange: false,
    });
  });

  it('a watch number wins', () => {
    const e = energy({ activity: 'cycle', durationMin: 35, distanceM: 10_000, kcal: 260, kcalKind: 'total' });
    expect(estimateSource(e, { ...base, kcalKind: 'total', activity: 'cycle', durationMin: 35, distanceM: 10_000 })).toEqual({
      kind: 'device',
      kcalKind: 'total',
    });
  });
});

describe('approxKcal', () => {
  it('rounds to 10, keeps small numbers exact', () => {
    expect(approxKcal(251)).toBe(250);
    expect(approxKcal(255)).toBe(260);
    expect(approxKcal(7)).toBe(7);
    expect(approxKcal(0)).toBe(0);
    expect(approxKcal(-5)).toBe(0);
  });
});
