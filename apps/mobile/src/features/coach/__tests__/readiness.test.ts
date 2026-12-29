import { workout } from '@aurafit/core';

import {
  READINESS_FACTORS,
  READINESS_RAMPS,
  buildReadinessInput,
  readinessCoverage,
  readinessFactorRows,
  type ReadinessSources,
} from '../readiness';

/** Input with only `code` present, at `x` on the factor's own scale (see READINESS_RAMPS units). */
function only(code: workout.ReadinessFactorCode, x: number): workout.ReadinessInput {
  switch (code) {
    case 'sleep_duration':
      return { sleepMin: x * 4.8, sleepTargetMin: 480 };
    case 'sleep_quality':
      return { sleepQuality: x };
    case 'kcal_yesterday':
      return { kcalYesterday: x * 20, kcalTargetYesterday: 2000 };
    case 'protein_yesterday':
      return { proteinYesterdayG: x, proteinTargetG: 100 };
    case 'training_load':
      return { hardSetsLast3Days: x / 5, baselineHardSets3Days: 20 };
    case 'resting_hr':
      return { restingHr: 55 + x, restingHrBaseline: 55 };
    case 'muscle_recovery':
      return { plannedMusclesRecoveryPct: x };
  }
}

const SOURCES: ReadinessSources = {
  sleepMin: 420,
  sleepTargetMin: 480,
  sleepQuality: null,
  kcalYesterday: 2080,
  kcalTargetYesterday: 2150,
  proteinYesterdayG: 60,
  proteinTargetG: 140,
  load: { last3: 24, baseline: 18 },
  restingHr: null,
  restingHrBaseline: null,
  plannedMusclesRecoveryPct: 92,
};

describe('READINESS_RAMPS (explanation copy)', () => {
  it.each(READINESS_FACTORS)('matches computeReadiness for %s', (code) => {
    const { zero, full } = READINESS_RAMPS[code];
    const at = (x: number) => workout.computeReadiness(only(code, x)).factors[0];
    expect(at(zero)).toMatchObject({ code, score: 0 });
    expect(at(full)).toMatchObject({ code, score: 100 });
    expect(at((zero + full) / 2)?.score).toBe(50);
  });

  it('covers every core factor', () => {
    expect([...READINESS_FACTORS].sort()).toEqual(Object.keys(workout.READINESS_WEIGHTS).sort());
  });
});

describe('buildReadinessInput', () => {
  it('passes the values through and drops the training load without a usual amount', () => {
    const input = buildReadinessInput(SOURCES);
    expect(input).toMatchObject({ sleepMin: 420, hardSetsLast3Days: 24, baselineHardSets3Days: 18, plannedMusclesRecoveryPct: 92 });
    const fresh = buildReadinessInput({ ...SOURCES, load: { last3: 9, baseline: null } });
    expect(fresh.hardSetsLast3Days).toBeNull();
    expect(workout.computeReadiness(fresh).factors.map((f) => f.code)).not.toContain('training_load');
  });

  it('reads a closed day without food as not known, not as eating nothing', () => {
    const input = buildReadinessInput({ ...SOURCES, kcalYesterday: 0, proteinYesterdayG: 0 });
    expect(input).toMatchObject({ kcalYesterday: null, proteinYesterdayG: null });
    const missing = readinessFactorRows(workout.computeReadiness(input), input).filter((r) => !r.counted);
    expect(missing.map((r) => [r.code, r.missing])).toEqual(
      expect.arrayContaining([
        ['kcal_yesterday', 'no_yesterday'],
        ['protein_yesterday', 'no_yesterday'],
      ]),
    );
  });
});

describe('day one: a single known factor', () => {
  const input = buildReadinessInput({
    ...SOURCES,
    sleepMin: null,
    kcalYesterday: null,
    proteinYesterdayG: null,
    load: { last3: 0, baseline: null },
    plannedMusclesRecoveryPct: 100,
  });
  const result = workout.computeReadiness(input);

  it('gives no number and no advice to try a record', () => {
    expect(result.score).toBeNull();
    expect(result.recommendation).toBe('as_planned');
    expect(workout.READINESS_MIN_FACTORS).toBe(2);
  });

  it('still lists what is known and what is missing', () => {
    const rows = readinessFactorRows(result, input);
    expect(rows.filter((r) => r.counted).map((r) => r.code)).toEqual(['muscle_recovery']);
    expect(rows).toHaveLength(READINESS_FACTORS.length);
    expect(readinessCoverage(result)).toMatchObject({ counted: 1, total: READINESS_FACTORS.length });
  });
});

describe('readinessFactorRows', () => {
  const input = buildReadinessInput(SOURCES);
  const result = workout.computeReadiness(input);
  const rows = readinessFactorRows(result, input);

  it('lists every factor once: counted ones (weakest first) then the missing ones', () => {
    expect(rows.map((r) => r.code).sort()).toEqual([...READINESS_FACTORS].sort());
    const counted = rows.filter((r) => r.counted);
    expect(counted.map((r) => r.code)).toEqual(result.factors.map((f) => f.code));
    expect(rows.slice(0, counted.length).every((r) => r.counted)).toBe(true);
    const scores = counted.map((r) => r.score ?? 0);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });

  it('uses the core scores and shares, which add up to ~100 %', () => {
    for (const r of rows.filter((x) => x.counted)) {
      const f = result.factors.find((x) => x.code === r.code)!;
      expect(r.score).toBe(f.score);
      expect(r.sharePct).toBe(Math.round(f.weight * 100));
      expect(r.baseWeightPct).toBe(Math.round(workout.READINESS_WEIGHTS[r.code] * 100));
    }
    const total = rows.reduce((s, r) => s + (r.sharePct ?? 0), 0);
    expect(Math.abs(total - 100)).toBeLessThanOrEqual(2);
  });

  it('shows the numbers behind each factor', () => {
    const by = Object.fromEntries(rows.map((r) => [r.code, r]));
    expect(by.sleep_duration?.values).toEqual({ min: 420, target: 480, pct: 88 });
    expect(by.kcal_yesterday?.values).toEqual({ kcal: 2080, target: 2150, pct: 97 });
    expect(by.protein_yesterday?.values).toEqual({ g: 60, target: 140, pct: 43 });
    expect(by.training_load?.values).toEqual({ sets: 24, usual: 18, pct: 133 });
    expect(by.muscle_recovery?.values).toEqual({ pct: 92 });
  });

  it('explains why a factor is not counted', () => {
    const missing = Object.fromEntries(rows.filter((r) => !r.counted).map((r) => [r.code, r.missing]));
    expect(missing).toEqual({ sleep_quality: 'no_quality', resting_hr: 'no_watch' });

    const empty = buildReadinessInput({
      ...SOURCES,
      sleepMin: null,
      kcalYesterday: 1800,
      kcalTargetYesterday: null,
      proteinYesterdayG: null,
      load: { last3: 0, baseline: null },
      restingHr: 58,
      plannedMusclesRecoveryPct: null,
    });
    const reasons = Object.fromEntries(
      readinessFactorRows(workout.computeReadiness(empty), empty).map((r) => [r.code, r.missing]),
    );
    expect(reasons).toEqual({
      sleep_duration: 'no_sleep',
      sleep_quality: 'no_quality',
      kcal_yesterday: 'no_target',
      protein_yesterday: 'no_yesterday',
      training_load: 'no_history',
      resting_hr: 'no_baseline',
      muscle_recovery: 'no_plan',
    });
  });
});

describe('readinessCoverage', () => {
  it('reports how much of the model is backed by data', () => {
    const input = buildReadinessInput(SOURCES);
    const cov = readinessCoverage(workout.computeReadiness(input));
    // sleep 30 + kcal 10 + protein 10 + load 15 + muscles 15 = 80 %
    expect(cov).toEqual({ pct: 80, counted: 5, total: 7, confidence: 'high' });
    expect(readinessCoverage(workout.computeReadiness({ sleepQuality: 3 })).confidence).toBe('low');
    expect(readinessCoverage(workout.computeReadiness({})).pct).toBe(0);
  });
});
