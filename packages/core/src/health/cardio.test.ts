import {
  CARDIO_ACTIVITIES,
  CARDIO_MET,
  aggregateCardio,
  cardioMetadata,
  cardioPeriod,
  cardioSessionFromSample,
  dailyHeartRate,
  elapsedDays,
  estimateCardioKcal,
  estimateMet,
  hrZoneFor,
  hrZoneRanges,
  moderateEquivalentMinutes,
  paceMinPerKm,
  parseCardioMetadata,
  resolveHrMax,
  restingHrStats,
  restingHrTrend,
  sessionIntensity,
  sessionKcal,
  sessionsInRange,
  shiftCardioPeriod,
  speedKmh,
  splitPace,
  summarizeCardio,
  tanakaHrMax,
  whoProgress,
  type CardioSession,
} from './cardio';
import { CANONICAL_UNIT } from './samples';

const s = (p: Partial<CardioSession> & Pick<CardioSession, 'localDate' | 'durationMin'>): CardioSession => ({
  activity: 'other',
  ...p,
});

describe('HRmax (Tanaka) and override', () => {
  it('208 − 0.7 × age, rounded', () => {
    expect(tanakaHrMax(30)).toBe(187);
    expect(tanakaHrMax(45)).toBe(177); // 176.5 → 177
    expect(tanakaHrMax(20)).toBe(194);
  });

  it('rejects implausible ages', () => {
    expect(() => tanakaHrMax(5)).toThrow(RangeError);
    expect(() => tanakaHrMax(Number.NaN)).toThrow(RangeError);
  });

  it('override (100–230) → age → default age 30', () => {
    expect(resolveHrMax({ age: 40, overrideBpm: 195 })).toEqual({ bpm: 195, source: 'override', age: null });
    expect(resolveHrMax({ age: 40, overrideBpm: 260 })).toEqual({ bpm: 180, source: 'age', age: 40 });
    expect(resolveHrMax({ age: 40 })).toEqual({ bpm: 180, source: 'age', age: 40 });
    expect(resolveHrMax({ age: null })).toEqual({ bpm: 187, source: 'default', age: 30 });
    expect(resolveHrMax({ age: 3 })).toMatchObject({ source: 'default' });
  });
});

describe('heart-rate zones', () => {
  it('builds non-overlapping bpm ranges from %HRmax', () => {
    expect(hrZoneRanges(200)).toEqual([
      { zone: 1, minBpm: 100, maxBpm: 119 },
      { zone: 2, minBpm: 120, maxBpm: 139 },
      { zone: 3, minBpm: 140, maxBpm: 159 },
      { zone: 4, minBpm: 160, maxBpm: 179 },
      { zone: 5, minBpm: 180, maxBpm: 200 },
    ]);
  });

  it('classifies a heart rate (0 below zone 1, ≥ HRmax stays zone 5)', () => {
    expect(hrZoneFor(99, 200)).toBe(0);
    expect(hrZoneFor(100, 200)).toBe(1);
    expect(hrZoneFor(139, 200)).toBe(2);
    expect(hrZoneFor(140, 200)).toBe(3);
    expect(hrZoneFor(165, 200)).toBe(4);
    expect(hrZoneFor(180, 200)).toBe(5);
    expect(hrZoneFor(210, 200)).toBe(5);
  });

  it('agrees with the displayed ranges at every bpm', () => {
    const ranges = hrZoneRanges(187);
    for (const r of ranges) {
      expect(hrZoneFor(r.minBpm, 187)).toBe(r.zone);
      expect(hrZoneFor(r.maxBpm, 187)).toBe(r.zone);
    }
  });
});

describe('MET and kcal estimate', () => {
  it('has a MET for every activity', () => {
    for (const a of CARDIO_ACTIVITIES) expect(CARDIO_MET[a]).toBeGreaterThan(0);
  });

  it('uses the ACSM running / walking equations when the speed is known', () => {
    // 10 km/h = 166.7 m/min → VO₂ 36.8 → 10.5 MET
    expect(estimateMet('run', 10)).toBe(10.5);
    // 5 km/h = 83.3 m/min → VO₂ 11.8 → 3.4 MET
    expect(estimateMet('walk', 5)).toBe(3.4);
    // outside the equations' range → table value
    expect(estimateMet('walk', 12)).toBe(CARDIO_MET.walk);
    expect(estimateMet('run', null)).toBe(CARDIO_MET.run);
  });

  it('uses Compendium speed bands for cycling', () => {
    expect(estimateMet('cycle', 14)).toBe(4.0);
    expect(estimateMet('cycle', 20)).toBe(8.0);
    expect(estimateMet('cycle', 28)).toBe(12.0);
    expect(estimateMet('cycle', 35)).toBe(15.8);
    expect(estimateMet('cycle')).toBe(7.5);
    expect(estimateMet('swim', 3)).toBe(CARDIO_MET.swim);
  });

  it('kcal = MET × kg × h', () => {
    expect(estimateCardioKcal({ met: 8, weightKg: 70, durationMin: 30 })).toBe(280);
    expect(estimateCardioKcal({ met: 3.5, weightKg: 60, durationMin: 45 })).toBe(158); // 157.5
    expect(estimateCardioKcal({ met: 8, weightKg: null, durationMin: 30 })).toBeNull();
    expect(estimateCardioKcal({ met: 8, weightKg: 70, durationMin: 0 })).toBe(0);
  });

  it('prefers entered kcal over the estimate', () => {
    const run = s({ localDate: '2026-12-07', durationMin: 30, activity: 'hiit' });
    expect(sessionKcal({ ...run, kcal: 410 }, 70)).toEqual({ kcal: 410, estimated: false });
    expect(sessionKcal(run, 70)).toEqual({ kcal: 280, estimated: true });
    expect(sessionKcal(run, null)).toBeNull();
  });
});

describe('pace and speed', () => {
  it('computes min/km and km/h from distance', () => {
    expect(paceMinPerKm(30, 5000)).toBe(6);
    expect(speedKmh(30, 5000)).toBe(10);
    expect(paceMinPerKm(30, null)).toBeNull();
    expect(speedKmh(0, 5000)).toBeNull();
  });

  it('splits pace into minutes and seconds with carry', () => {
    expect(splitPace(5.75)).toEqual({ min: 5, sec: 45 });
    expect(splitPace(4.9999)).toEqual({ min: 5, sec: 0 });
  });
});

describe('intensity and moderate-equivalent minutes', () => {
  const HRMAX = 190;

  it('zone ≥ 4 counts double', () => {
    const z4 = s({ localDate: '2026-12-07', durationMin: 30, activity: 'elliptical', avgHr: 160 });
    expect(sessionIntensity(z4, HRMAX)).toBe('vigorous');
    expect(moderateEquivalentMinutes(z4, HRMAX)).toBe(60);
  });

  it('high-MET activity counts double even without HR', () => {
    const run = s({ localDate: '2026-12-07', durationMin: 25, activity: 'run' });
    expect(moderateEquivalentMinutes(run, HRMAX)).toBe(50);
  });

  it('RPE ≥ 7 counts double', () => {
    const hard = s({ localDate: '2026-12-07', durationMin: 20, activity: 'elliptical', rpe: 8 });
    expect(sessionIntensity(hard, HRMAX)).toBe('vigorous');
  });

  it('a normal walk is moderate', () => {
    const walk = s({ localDate: '2026-12-07', durationMin: 40, activity: 'walk' });
    expect(sessionIntensity(walk, HRMAX)).toBe('moderate');
    expect(moderateEquivalentMinutes(walk, HRMAX)).toBe(40);
  });

  it('a slow stroll with low HR is light and does not count', () => {
    const stroll = s({ localDate: '2026-12-07', durationMin: 40, activity: 'walk', distanceM: 2000, avgHr: 95 });
    expect(sessionIntensity(stroll, HRMAX)).toBe('light');
    expect(moderateEquivalentMinutes(stroll, HRMAX)).toBe(0);
  });

  it('a stroll with zone-2 HR is still moderate', () => {
    const brisk = s({ localDate: '2026-12-07', durationMin: 40, activity: 'walk', distanceM: 2000, avgHr: 125 });
    expect(sessionIntensity(brisk, HRMAX)).toBe('moderate');
  });
});

describe('metadata', () => {
  it('stores only filled fields, rounded', () => {
    expect(cardioMetadata({ activity: 'run', distanceM: 5210.4, avgHr: 148.6, kcal: null, note: '  easy  ' })).toEqual({
      activity: 'run',
      distance_m: 5210,
      avg_hr: 149,
      note: 'easy',
    });
    expect(cardioMetadata({ activity: 'swim', note: '   ' })).toEqual({ activity: 'swim' });
  });

  it('parses stored metadata defensively', () => {
    expect(parseCardioMetadata({ activity: 'run', distance_m: 5000, avg_hr: '150', max_hr: 999, rpe: 11 })).toEqual({
      activity: 'run',
      distance_m: 5000,
      avg_hr: 150,
      max_hr: null,
      kcal: null,
      rpe: null,
      note: null,
    });
    expect(parseCardioMetadata(null).activity).toBe('other');
    expect(parseCardioMetadata({ activity: 'skydiving' }).activity).toBe('other');
  });

  it('maps a health_samples row to a session', () => {
    expect(
      cardioSessionFromSample({
        id: 'x',
        local_date: '2026-12-08',
        start_at: '2026-12-08T00:00:00Z',
        value: '32.00',
        metadata: { activity: 'cycle', distance_m: 12000 },
        source: 'manual',
      }),
    ).toMatchObject({ id: 'x', localDate: '2026-12-08', durationMin: 32, activity: 'cycle', distanceM: 12000, avgHr: null });
  });

  it('canonical units for the new sample types', () => {
    expect(CANONICAL_UNIT.cardio_session).toBe('min');
    expect(CANONICAL_UNIT.heart_rate).toBe('bpm');
  });
});

describe('summaries and buckets', () => {
  const ctx = { hrMax: 190, weightKg: 70 };
  const sessions: CardioSession[] = [
    s({ localDate: '2026-12-07', durationMin: 30, activity: 'run', distanceM: 5000, avgHr: 150 }), // Mon, Z3, vigorous by MET
    s({ localDate: '2026-12-07', durationMin: 20, activity: 'walk' }), // no HR
    s({ localDate: '2026-12-09', durationMin: 45, activity: 'cycle', kcal: 400, avgHr: 170 }), // Z4
    s({ localDate: '2026-12-15', durationMin: 10, activity: 'hiit' }), // next week
  ];

  it('summarizes totals, intensity and zones', () => {
    const week = sessionsInRange(sessions, { start: '2026-12-07', end: '2026-12-13' });
    const t = summarizeCardio(week, ctx);
    expect(t).toMatchObject({
      sessions: 3,
      minutes: 95,
      distanceM: 5000,
      vigorousMin: 75,
      moderateMin: 20,
      lightMin: 0,
      moderateEqMin: 170,
      noHrMin: 20,
      belowZoneMin: 0,
      kcalEstimated: true,
      kcalMissing: 0,
    });
    expect(t.zoneMin).toEqual({ 1: 0, 2: 0, 3: 30, 4: 45, 5: 0 });
    // run 10 km/h → 10.5 MET × 70 × 0.5 = 367.5 → 368; walk 3.5 × 70 × 1/3 = 81.7 → 82; cycle 400
    expect(t.kcal).toBe(368 + 82 + 400);
  });

  it('counts sessions without weight or kcal as missing', () => {
    const t = summarizeCardio([s({ localDate: '2026-12-07', durationMin: 30, activity: 'run' })], { hrMax: 190 });
    expect(t.kcalMissing).toBe(1);
    expect(t.kcal).toBe(0);
  });

  it('sorts sessions newest first', () => {
    const list = sessionsInRange(
      [
        s({ localDate: '2026-12-07', durationMin: 1, startAt: '2026-12-07T01:00:00Z', id: 'a' }),
        s({ localDate: '2026-12-08', durationMin: 1, id: 'b' }),
        s({ localDate: '2026-12-07', durationMin: 1, startAt: '2026-12-07T09:00:00Z', id: 'c' }),
      ],
      { start: '2026-12-01', end: '2026-12-31' },
    );
    expect(list.map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });

  it('daily buckets cover every date with zeros', () => {
    const b = aggregateCardio(sessions, { start: '2026-12-07', end: '2026-12-13' }, 'day', ctx);
    expect(b).toHaveLength(7);
    expect(b.map((x) => x.minutes)).toEqual([50, 0, 45, 0, 0, 0, 0]);
    expect(b[0]).toMatchObject({ start: '2026-12-07', end: '2026-12-07', sessions: 2 });
  });

  it('weekly buckets are Monday-first and clipped to the range', () => {
    const b = aggregateCardio(sessions, { start: '2026-12-01', end: '2026-12-16' }, 'week', ctx);
    expect(b.map((x) => [x.start, x.end])).toEqual([
      ['2026-12-01', '2026-12-06'],
      ['2026-12-07', '2026-12-13'],
      ['2026-12-14', '2026-12-16'],
    ]);
    expect(b.map((x) => x.minutes)).toEqual([0, 95, 10]);
    expect(b[1]!.moderateEqMin).toBe(170);
  });

  it('monthly buckets follow calendar months', () => {
    const b = aggregateCardio(sessions, { start: '2026-11-15', end: '2026-12-31' }, 'month', ctx);
    expect(b.map((x) => [x.start, x.end, x.sessions])).toEqual([
      ['2026-11-15', '2026-11-30', 0],
      ['2026-12-01', '2026-12-31', 4],
    ]);
  });

  it('returns no buckets for an empty range', () => {
    expect(aggregateCardio(sessions, { start: '2026-12-10', end: '2026-12-01' }, 'day', ctx)).toEqual([]);
  });
});

describe('report periods', () => {
  it('week / month / three months around an anchor', () => {
    expect(cardioPeriod('week', '2026-12-10')).toEqual({ kind: 'week', start: '2026-12-07', end: '2026-12-13', bucket: 'day' });
    expect(cardioPeriod('month', '2026-02-10')).toEqual({ kind: 'month', start: '2026-02-01', end: '2026-02-28', bucket: 'day' });
    expect(cardioPeriod('threeMonths', '2026-01-20')).toEqual({
      kind: 'threeMonths',
      start: '2025-11-01',
      end: '2026-01-31',
      bucket: 'week',
    });
  });

  it('shifts periods back and forth', () => {
    const w = cardioPeriod('week', '2026-12-10');
    expect(shiftCardioPeriod(w, -1)).toMatchObject({ start: '2026-11-30', end: '2026-12-06' });
    const m = cardioPeriod('month', '2026-03-31');
    expect(shiftCardioPeriod(m, -1)).toMatchObject({ start: '2026-02-01', end: '2026-02-28' });
    expect(shiftCardioPeriod(m, 10)).toMatchObject({ start: '2027-01-01', end: '2027-01-31' });
    const q = cardioPeriod('threeMonths', '2026-12-10');
    expect(shiftCardioPeriod(q, -1)).toMatchObject({ start: '2026-07-01', end: '2026-09-30' });
  });

  it('elapsed days stop at today', () => {
    const m = cardioPeriod('month', '2026-12-10');
    expect(elapsedDays(m, '2026-12-10')).toBe(10);
    expect(elapsedDays(m, '2027-01-05')).toBe(31);
    expect(elapsedDays(m, '2026-11-30')).toBe(0);
  });

  it('WHO progress: week total vs 150, longer periods as weekly average', () => {
    const w = cardioPeriod('week', '2026-12-10');
    expect(whoProgress(w, 170, '2026-12-10')).toEqual({ mode: 'week', value: 170, target: 150, ratio: 170 / 150, met: true });
    const m = cardioPeriod('month', '2026-12-10');
    // 14 elapsed days = 2 weeks → 300 / 2 = 150 per week
    expect(whoProgress(m, 300, '2026-12-14')).toMatchObject({ mode: 'weeklyAverage', value: 150, met: true });
    // day 2 of the month is not extrapolated: at least one week
    expect(whoProgress(m, 60, '2026-12-02')).toMatchObject({ value: 60, met: false });
  });
});

describe('resting heart rate', () => {
  const samples = [
    { local_date: '2026-11-30', value: 64 },
    { local_date: '2026-12-02', value: 62 },
    { local_date: '2026-12-08', value: 60 },
    { local_date: '2026-12-08', value: 58, source: 'apple_health' as const },
    { local_date: '2026-12-10', value: '57.00' },
    { local_date: '2026-12-11', value: 400 }, // invalid, dropped
  ];

  it('one value per day, device data wins', () => {
    expect(dailyHeartRate(samples)).toEqual([
      { date: '2026-11-30', bpm: 64 },
      { date: '2026-12-02', bpm: 62 },
      { date: '2026-12-08', bpm: 58 },
      { date: '2026-12-10', bpm: 57 },
    ]);
  });

  it('average, latest and change vs the previous period', () => {
    const cur = { start: '2026-12-07', end: '2026-12-13' };
    const prev = { start: '2026-11-30', end: '2026-12-06' };
    expect(restingHrStats(samples, cur, prev)).toEqual({
      avg: 57.5,
      latest: { date: '2026-12-10', bpm: 57 },
      previousAvg: 63,
      change: -5.5,
      days: 2,
    });
  });

  it('no data → nulls', () => {
    expect(restingHrStats([], { start: '2026-12-07', end: '2026-12-13' }, { start: '2026-11-30', end: '2026-12-06' })).toEqual({
      avg: null,
      latest: null,
      previousAvg: null,
      change: null,
      days: 0,
    });
  });

  it('trend: daily points with a trailing 7-day mean', () => {
    const trend = restingHrTrend(samples, { start: '2026-12-07', end: '2026-12-13' });
    expect(trend.map((p) => p.date)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10']);
    // 12-08 window 12-02…12-08: 62, 58 → 60
    expect(trend[0]).toEqual({ date: '2026-12-08', bpm: 58, avg: 60 });
    expect(trend[1]).toEqual({ date: '2026-12-09', bpm: null, avg: 58 }); // 12-03…12-09: 58
    expect(trend[2]).toEqual({ date: '2026-12-10', bpm: 57, avg: 57.5 }); // 12-04…12-10: 58, 57
  });
});
