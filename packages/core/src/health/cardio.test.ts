import {
  CARDIO_ACTIVITIES,
  CARDIO_MET,
  GYM_MET,
  SESSION_ERROR_SHARE,
  aggregateCardio,
  cardioMetadata,
  cardioPeriod,
  cardioSessionEnergy,
  cardioSessionFromSample,
  dailyHeartRate,
  elapsedDays,
  estimateCardioKcal,
  estimateMet,
  hrReserveMet,
  hrZoneFor,
  hrZoneRanges,
  moderateEquivalentMinutes,
  paceMinPerKm,
  parseCardioMetadata,
  resolveHrMax,
  restKcal,
  restingHrStats,
  restingHrTrend,
  sessionEnergy,
  sessionIntensity,
  sessionKcal,
  sessionsInRange,
  shiftCardioPeriod,
  speedKmh,
  speedMet,
  splitPace,
  summarizeCardio,
  tanakaHrMax,
  whoProgress,
  type CardioSession,
  type SessionEnergyInput,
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

// PO persona (research 06 §5): male, 28 y, 172 cm, 74 kg, BMR 1,680 → resting burn 70 kcal/h;
// resting HR 62, HRmax 188 (Tanaka 208 − 0.7 × 28 = 188.4).
const ME = { weightKg: 74, bmrKcal: 1680, age: 28, restHr: 62, hrMax: 188 } as const;
const energy = (input: Omit<SessionEnergyInput, 'weightKg' | 'bmrKcal'> & Partial<SessionEnergyInput>) =>
  sessionEnergy({ ...ME, ...input });

describe('session energy (HLT-08, research 06 §5 table)', () => {
  it('weights: table only, light 3.5 / heavy 5.0 MET, net of resting burn (AC-3)', () => {
    expect(energy({ activity: 'gym', durationMin: 60 })).toMatchObject({
      method: 'table',
      met: 3.5,
      grossKcal: 259,
      restKcal: 70,
      netKcal: 189,
      speedKmh: null,
      errorShare: 0.25,
    });
    expect(energy({ activity: 'gym', durationMin: 60, gymLevel: 'heavy' })).toMatchObject({ met: 5, grossKcal: 370, netKcal: 300 });
    // the heart rate never drives a weights estimate
    expect(energy({ activity: 'gym', durationMin: 60, avgHr: 150 }).method).toBe('table');
  });

  it('run 10 km in 60 min: speed (ACSM) → 709 net, 640–780 (AC-1)', () => {
    const run = energy({ activity: 'run', durationMin: 60, distanceM: 10_000 });
    expect(run).toMatchObject({
      method: 'speed',
      met: 10.5,
      speedKmh: 10,
      grossKcal: 779,
      restKcal: 70,
      netKcal: 709,
      lowKcal: 640,
      highKcal: 780,
      errorShare: 0.1,
      vo2max: null,
      hrMax: null,
    });
    // run / walk keep the speed even with a valid heart rate
    expect(energy({ activity: 'run', durationMin: 60, distanceM: 10_000, avgHr: 160 }).method).toBe('speed');
    // the old display rounded the MET first (10.5 × 74 = 777)
    expect(estimateCardioKcal({ met: estimateMet('run', 10), weightKg: 74, durationMin: 60 })).toBe(777);
  });

  it('cycling by 2024 speed band: 20 km / 67 min → 484, 60 km / 3 h → 1,566 (AC-4)', () => {
    expect(energy({ activity: 'cycle', durationMin: 67, distanceM: 20_000 })).toMatchObject({
      method: 'speed',
      met: 6.8,
      grossKcal: 562,
      restKcal: 78,
      netKcal: 484,
    });
    expect(energy({ activity: 'cycle', durationMin: 180, distanceM: 60_000 })).toMatchObject({
      method: 'speed',
      met: 8,
      grossKcal: 1776,
      restKcal: 210,
      netKcal: 1566,
    });
  });

  it('cycling prefers the heart-rate reserve over speed: HR 135 → 591, VO₂max ≈ 46', () => {
    const ride = energy({ activity: 'cycle', durationMin: 67, distanceM: 20_000, avgHr: 135 });
    expect(ride).toMatchObject({ method: 'hr', met: 8.1, grossKcal: 669, restKcal: 78, netKcal: 591, hrMax: 188, errorShare: 0.2 });
    expect(Math.round(ride.vo2max!)).toBe(46);
    // HRmax from the age (Tanaka, rounded 188) gives the same result
    expect(energy({ activity: 'cycle', durationMin: 67, distanceM: 20_000, avgHr: 135, hrMax: null }).netKcal).toBe(591);
  });

  it('walk 5 km / 60 min → 180, swim 45 min → 280', () => {
    expect(energy({ activity: 'walk', durationMin: 60, distanceM: 5000 })).toMatchObject({
      method: 'speed',
      met: 3.4,
      grossKcal: 250,
      netKcal: 180,
    });
    expect(energy({ activity: 'swim', durationMin: 45 })).toMatchObject({
      method: 'table',
      met: 6,
      grossKcal: 333,
      restKcal: 53,
      netKcal: 280,
    });
    expect(energy({ activity: 'swim', durationMin: 45, avgHr: 140 }).method).toBe('hr');
  });

  it('device kcal: "active" is already net, "total" has the resting part removed (BR-3)', () => {
    expect(energy({ activity: 'run', durationMin: 60, deviceKcal: 650 })).toMatchObject({
      method: 'device',
      met: null,
      grossKcal: 720,
      restKcal: 70,
      netKcal: 650,
      lowKcal: 460,
      highKcal: 850,
      errorShare: 0.3,
    });
    expect(energy({ activity: 'run', durationMin: 60, deviceKcal: 800, deviceKind: 'total' })).toMatchObject({
      grossKcal: 800,
      netKcal: 730,
    });
    expect(energy({ activity: 'walk', durationMin: 60, deviceKcal: 50, deviceKind: 'total' }).netKcal).toBe(0);
    // device first, even over speed and heart rate; it needs no weight
    expect(energy({ activity: 'run', durationMin: 60, distanceM: 10_000, avgHr: 160, deviceKcal: 650 }).method).toBe('device');
    expect(sessionEnergy({ activity: 'gym', durationMin: 60, deviceKcal: 300, weightKg: Number.NaN, bmrKcal: 1680 }).netKcal).toBe(300);
  });

  it('heart-rate reserve needs a resting HR and HRrest + 20 ≤ avg ≤ HRmax', () => {
    const swim = (avgHr: number, restHr: number | null = 62) => energy({ activity: 'swim', durationMin: 45, avgHr, restHr }).method;
    expect(swim(81)).toBe('table'); // 19 above resting
    expect(swim(82)).toBe('hr');
    expect(swim(188)).toBe('hr');
    expect(swim(189)).toBe('table'); // above HRmax
    expect(swim(140, null)).toBe('table');
  });

  it('maps every activity: no speed equation → heart rate → table', () => {
    for (const activity of CARDIO_ACTIVITIES) {
      const e = energy({ activity, durationMin: 30, distanceM: 5000 });
      expect(e.netKcal).toBeGreaterThan(0);
      expect(['speed', 'table']).toContain(e.method);
    }
    expect(energy({ activity: 'row', durationMin: 30, distanceM: 6000 })).toMatchObject({ method: 'table', met: CARDIO_MET.row });
    expect(energy({ activity: 'row', durationMin: 30, distanceM: 6000, avgHr: 150 }).method).toBe('hr');
    // run at 5 km/h is outside the running equation → table
    expect(energy({ activity: 'run', durationMin: 60, distanceM: 5000 })).toMatchObject({ method: 'table', met: CARDIO_MET.run });
    // cycling above 60 km/h is not plausible → table
    expect(energy({ activity: 'cycle', durationMin: 60, distanceM: 70_000 })).toMatchObject({ method: 'table', met: CARDIO_MET.cycle });
  });

  it('zero duration gives zero; bad BMR / weight throw', () => {
    expect(energy({ activity: 'run', durationMin: 0, distanceM: 5000 })).toMatchObject({ grossKcal: 0, restKcal: 0, netKcal: 0, speedKmh: null });
    expect(() => energy({ activity: 'run', durationMin: 30, bmrKcal: 0 })).toThrow(RangeError);
    expect(() => energy({ activity: 'run', durationMin: 30, weightKg: 0 })).toThrow(RangeError);
  });

  it('building blocks: resting burn, HR-reserve MET, unrounded speed MET', () => {
    expect(restKcal(1680, 60)).toBe(70);
    expect(restKcal(1680, 45)).toBe(53); // 52.5
    expect(restKcal(1680, 0)).toBe(0);
    const hr = hrReserveMet({ avgHr: 135, restHr: 62, hrMax: 188 })!;
    expect(hr.vo2max).toBeCloseTo(46.39, 2); // 15.3 × 188 / 62
    expect(hr.met).toBeCloseTo(8.1, 2);
    expect(hrReserveMet({ avgHr: 135, restHr: null, hrMax: 188 })).toBeNull();
    expect(speedMet('run', 10)).toBeCloseTo(10.524, 3);
    expect(speedMet('walk', 12)).toBeNull();
    expect(speedMet('swim', 3)).toBeNull();
    expect(GYM_MET).toEqual({ light: 3.5, heavy: 5 });
    expect(SESSION_ERROR_SHARE).toEqual({ device: 0.3, speed: 0.1, hr: 0.2, table: 0.25 });
  });
});

describe('net kcal of stored sessions', () => {
  const run = s({ localDate: '2026-12-07', durationMin: 60, activity: 'run', distanceM: 10_000 });
  const ride = s({ localDate: '2026-12-08', durationMin: 67, activity: 'cycle', distanceM: 20_000, avgHr: 135 });

  it('sessionKcal returns net when given a BMR (entered kcal by its kind)', () => {
    expect(sessionKcal(run, 74, 1680)).toEqual({ kcal: 709, estimated: true });
    expect(sessionKcal({ ...run, kcal: 650 }, 74, 1680)).toEqual({ kcal: 650, estimated: false });
    expect(sessionKcal({ ...run, kcal: 800, kcalKind: 'total' }, null, 1680)).toEqual({ kcal: 730, estimated: false });
    expect(sessionKcal(run, null, 1680)).toBeNull();
    // without a BMR: unchanged legacy gross
    expect(sessionKcal(run, 74)).toEqual({ kcal: 777, estimated: true });
  });

  it('cardioSessionEnergy applies the resting HR', () => {
    expect(cardioSessionEnergy(ride, ME)).toMatchObject({ method: 'hr', netKcal: 591 });
    expect(cardioSessionEnergy(ride, { weightKg: 74, bmrKcal: 1680 })).toMatchObject({ method: 'speed', netKcal: 484 });
    expect(cardioSessionEnergy(ride, { weightKg: null, bmrKcal: 1680 })).toBeNull();
  });

  it('summarizeCardio totals are net when the context has a BMR', () => {
    expect(summarizeCardio([run, ride], { hrMax: 188, weightKg: 74, bmrKcal: 1680, restHr: 62 }).kcal).toBe(709 + 591);
    expect(summarizeCardio([run, ride], { hrMax: 188, weightKg: 74, bmrKcal: 1680 }).kcal).toBe(709 + 484);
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
    // the kind is only stored next to a kcal value
    expect(cardioMetadata({ activity: 'run', kcal: 512.4, kcalKind: 'total' })).toEqual({
      activity: 'run',
      kcal: 512,
      kcal_kind: 'total',
    });
    expect(cardioMetadata({ activity: 'run', kcalKind: 'total' })).toEqual({ activity: 'run' });
  });

  it('stores the treadmill incline for walks and runs only, in 0.5 % steps', () => {
    expect(cardioMetadata({ activity: 'walk', distanceM: 2500, inclinePct: 10.2 })).toEqual({
      activity: 'walk',
      distance_m: 2500,
      incline_pct: 10,
    });
    expect(cardioMetadata({ activity: 'walk', inclinePct: 40 })).toEqual({ activity: 'walk', incline_pct: 25 });
    expect(cardioMetadata({ activity: 'walk', inclinePct: 0 })).toEqual({ activity: 'walk' });
    expect(cardioMetadata({ activity: 'cycle', inclinePct: 5 })).toEqual({ activity: 'cycle' });
    expect(parseCardioMetadata({ activity: 'walk', incline_pct: 12 }).incline_pct).toBe(12);
    expect(parseCardioMetadata({ activity: 'walk', incline_pct: 30 }).incline_pct).toBeNull();
  });

  it('an incline walk burns more than the same walk on the level', () => {
    const body = { weightKg: 72, bmrKcal: 1688 };
    const walk = { activity: 'walk' as const, durationMin: 30, distanceM: 2500 };
    const level = cardioSessionEnergy(walk, body)!;
    const uphill = cardioSessionEnergy({ ...walk, inclinePct: 10 }, body)!;
    expect(level.method).toBe('speed');
    expect(uphill.method).toBe('speed');
    // 5 km/h for 30 min: 7.67 MET × 72 × 0.5 = 276 gross − 35 rest = 241 net.
    expect(uphill.netKcal).toBe(241);
    expect(uphill.netKcal).toBeGreaterThan(level.netKcal * 2.5);
  });

  it('parses stored metadata defensively', () => {
    expect(parseCardioMetadata({ activity: 'run', distance_m: 5000, avg_hr: '150', max_hr: 999, rpe: 11 })).toEqual({
      activity: 'run',
      distance_m: 5000,
      incline_pct: null,
      avg_hr: 150,
      max_hr: null,
      kcal: null,
      kcal_kind: null,
      rpe: null,
      note: null,
    });
    expect(parseCardioMetadata({ kcal: 300, kcal_kind: 'total' }).kcal_kind).toBe('total');
    expect(parseCardioMetadata({ kcal: 300, kcal_kind: 'gross' }).kcal_kind).toBeNull();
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
    ).toMatchObject({
      id: 'x',
      localDate: '2026-12-08',
      durationMin: 32,
      activity: 'cycle',
      distanceM: 12000,
      avgHr: null,
      kcalKind: null,
    });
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
