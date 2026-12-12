import {
  comparePaces,
  deadlineFromMonths,
  deadlineStatus,
  planSummary,
  planWeightPath,
  requiredRate,
  type PlanInput,
} from './plan';

/** NUT-17 persona: man 28 y, 172 cm, 74 kg, moderate activity, recomp, 74 → 67 kg, deadline 2 months. */
const START = '2026-12-12';
const persona: PlanInput = {
  sex: 'male',
  ageYears: 28,
  heightCm: 172,
  weightKg: 74,
  activityLevel: 'moderate',
  goal: 'recomp',
  pace: 'hard',
  experience: 'intermediate', // "Tập lại"
  startDate: START,
  targetWeightKg: 67,
  targetDate: deadlineFromMonths(START, 2),
};

describe('deadline helpers', () => {
  it('adds calendar months, clamped to the month end', () => {
    expect(deadlineFromMonths('2026-12-12', 1)).toBe('2027-01-12');
    expect(deadlineFromMonths('2026-12-12', 2)).toBe('2027-02-12');
    expect(deadlineFromMonths('2026-12-12', 6)).toBe('2027-06-12');
    expect(deadlineFromMonths('2027-01-31', 1)).toBe('2027-02-28');
  });

  it('AC-1: 74 → 67 kg in 2 months needs 0.79 kg/week (1.07 %): faster than the safe limit', () => {
    const r = requiredRate({ goal: 'recomp', weightKg: 74, targetWeightKg: 67, days: 62 })!;
    expect(r.kgPerWeek).toBeCloseTo(0.79, 2);
    expect(r.pctPerWeek).toBeCloseTo(1.07, 2);
    expect(r.status).toBe('over');
  });

  it('BR-7 zones (loss ≤ 0.5 / 0.75 / 1 %, gain ≤ 0.25 / 0.5 %)', () => {
    expect(deadlineStatus('lose_fat', 0.5)).toBe('easy');
    expect(deadlineStatus('lose_fat', 0.7)).toBe('ok');
    expect(deadlineStatus('recomp', 1)).toBe('hard');
    expect(deadlineStatus('recomp', 1.01)).toBe('over');
    expect(deadlineStatus('gain_muscle', 0.2)).toBe('easy');
    expect(deadlineStatus('gain_muscle', 0.5)).toBe('ok');
    expect(deadlineStatus('gain_muscle', 0.6)).toBe('over');
  });

  it('no required rate for maintain, a past deadline or a target on the wrong side', () => {
    expect(requiredRate({ goal: 'maintain', weightKg: 74, targetWeightKg: 67, days: 62 })).toBeNull();
    expect(requiredRate({ goal: 'recomp', weightKg: 74, targetWeightKg: 67, days: 0 })).toBeNull();
    expect(requiredRate({ goal: 'lose_fat', weightKg: 74, targetWeightKg: 78, days: 60 })).toBeNull();
    expect(requiredRate({ goal: 'gain_muscle', weightKg: 74, targetWeightKg: 70, days: 60 })).toBeNull();
  });
});

describe('planSummary – NUT-17 acceptance criteria', () => {
  it('AC-2: "Cấp tốc" → 1,790 kcal, −0.74 kg/week, ~16/2/2027, 4 days late, keep muscle', () => {
    const p = planSummary(persona);
    expect(p.tdeeKcal).toBe(2604);
    expect(p.kcal).toBe(1790);
    expect(p.pace).toBe('hard');
    expect(p.effectiveKgPerWeek).toBeCloseTo(0.74, 2);
    expect(p.days).toBe(66);
    expect(p.eta).toBe('2027-02-16');
    expect(p.etaRange).toEqual({ early: '2027-02-09', late: '2027-03-05', earlyDays: 59, lateDays: 83 });
    expect(p.deadline).toMatchObject({ date: '2027-02-12', days: 62, status: 'over', meets: false, lateDays: 4 });
    expect(p.muscle).toBe('keep_hard');
    expect(p.trainingSessionsPerWeek).toBe(3);
    expect(p.deltaKcal).toBe(814);
    expect(p.deltaSharePct).toBe(31);
    expect(p.result.targets).toMatchObject({ protein_g: 163, fat_g: 50, carb_g: 172, fiber_g: 25, sugar_g: 44 });
    expect(p.proteinPerMealG).toBe(41);
    expect(p.phases.map((x) => [x.kind, x.fromWeek, x.toWeek])).toEqual([
      ['deficit', 1, 10],
      ['reverse', 11, 12],
    ]);
    expect(p.safety.map((s) => [s.id, s.ok])).toEqual([
      ['rate', true],
      ['deficit_kcal', true],
      ['deficit_share', false], // only "Cấp tốc" may pass 25 % of TDEE
      ['floor', true],
      ['target_bmi', true],
      ['hard_weeks', true],
    ]);
  });

  it('AC-3: "Vừa" → 2,200 kcal, ~24/4/2027, fat loss + muscle gain', () => {
    const p = planSummary({ ...persona, pace: 'medium' });
    expect(p.kcal).toBe(2200);
    expect(p.eta).toBe('2027-04-24');
    expect(p.muscle).toBe('recomp');
    expect(p.trainingSessionsPerWeek).toBe(3);
    expect(p.deadline).toMatchObject({ meets: false, status: 'over' });
    expect(planSummary({ ...persona, pace: 'medium', experience: 'advanced' }).muscle).toBe('recomp_slow');
  });

  it('AC-4: woman 30 y, 158 cm, 60 kg, light, "Cấp tốc" → 1,280 kcal at the BMR floor, slower than chosen', () => {
    const p = planSummary({
      sex: 'female',
      ageYears: 30,
      heightCm: 158,
      weightKg: 60,
      activityLevel: 'light',
      goal: 'lose_fat',
      pace: 'hard',
      startDate: START,
      targetWeightKg: 55,
    });
    expect(p.hardAllowed).toBe(true); // BMI 24.0
    expect(p.kcal).toBe(1280);
    expect(p.result.explanation.floorApplied).toBe(true);
    expect(p.effectivePctPerWeek).toBeLessThan(p.pctPerWeek);
    expect(p.safety.find((s) => s.id === 'floor')).toEqual({ id: 'floor', ok: false, value: 1280, limit: 1280 });
  });

  it('AC-5: BMI < 23 → "Cấp tốc" is locked and falls back to "Nhanh"', () => {
    const p = planSummary({ ...persona, weightKg: 66, targetWeightKg: 62 }); // BMI 22.3
    expect(p.hardAllowed).toBe(false);
    expect(p.pace).toBe('fast');
    expect(p.paceReasons).toEqual(['hard_locked']);
  });

  it('AC-6: "Cấp tốc" needing > 12 weeks gets a 2-week diet break at weeks 13–14, then "Vừa"', () => {
    const p = planSummary({ ...persona, targetWeightKg: 60, targetDate: null });
    expect(p.phases.map((x) => [x.kind, x.fromWeek, x.toWeek, x.pace])).toEqual([
      ['deficit', 1, 12, 'hard'],
      ['diet_break', 13, 14, null],
      ['continue', 15, 28, 'medium'],
    ]);
    expect(p.phases[1]!.kcal).toBe(2604);
    expect(p.phases[2]!.kcal).toBe(2200);
    // 12 × 0.74 = 8.88 kg, 2 weeks flat, 5.12 kg at 0.367 kg/week ≈ 13.9 weeks → 27.9 weeks
    expect(p.weeks).toBeCloseTo(27.94, 1);
    expect(p.days).toBe(196);
    expect(p.safety.find((s) => s.id === 'hard_weeks')).toMatchObject({ ok: false, value: 19, limit: 12 });
  });
});

describe('planSummary – other goals', () => {
  const base = { ...persona, goal: 'lose_fat' as const, experience: null };

  it('fat loss keeps muscle and needs 2 sessions unless "Cấp tốc"', () => {
    const p = planSummary({ ...base, pace: 'medium' });
    expect(p.muscle).toBe('keep');
    expect(p.trainingSessionsPerWeek).toBe(2);
    expect(planSummary({ ...base, pace: 'hard' }).trainingSessionsPerWeek).toBe(3);
  });

  it('a deadline met gives days to spare', () => {
    const p = planSummary({ ...base, pace: 'medium', targetDate: deadlineFromMonths(START, 6) });
    expect(p.deadline).toMatchObject({ status: 'easy', meets: true });
    expect(p.deadline!.lateDays).toBeLessThan(0);
  });

  it('maintain: no ETA, no deadline, a single open phase', () => {
    const p = planSummary({ ...base, goal: 'maintain', pace: 'medium' });
    expect(p.kcal).toBe(2600);
    expect(p.diffKg).toBeNull();
    expect(p.eta).toBeNull();
    expect(p.deadline).toBeNull();
    expect(p.muscle).toBe('maintain');
    expect(p.phases).toEqual([
      { kind: 'maintain', fromWeek: 1, toWeek: null, pace: null, kcal: 2600, deltaKcal: 0, kgPerWeek: 0, pctPerWeek: 0 },
    ]);
    expect(p.safety.map((s) => s.id)).toEqual(['maintain']);
  });

  it('muscle gain: surplus ≤ 20 % TDEE, no "Cấp tốc", ETA to a higher target', () => {
    const p = planSummary({ ...base, goal: 'gain_muscle', pace: 'hard', targetWeightKg: 77 });
    expect(p.pace).toBe('fast');
    expect(p.muscle).toBe('gain');
    // 0.5 % × 74 = 0.37 kg → +407 kcal → 3,011 → 3,010
    expect(p.kcal).toBe(3010);
    expect(p.eta).not.toBeNull();
    expect(p.safety.map((s) => [s.id, s.ok])).toEqual([
      ['surplus_share', true],
      ['gain_rate', true],
    ]);
  });

  it('no target: open-ended phase, no ETA and no deadline', () => {
    const p = planSummary({ ...base, pace: 'medium', targetWeightKg: null, targetDate: '2027-03-01' });
    expect(p.eta).toBeNull();
    expect(p.deadline).toBeNull();
    expect(p.phases).toHaveLength(1);
    expect(p.phases[0]).toMatchObject({ kind: 'deficit', toWeek: null });
  });
});

describe('comparePaces / planWeightPath', () => {
  it('one summary per pace, on time or late against the deadline (FR-4)', () => {
    const all = comparePaces(persona);
    expect(Object.keys(all)).toEqual(['slow', 'medium', 'fast', 'hard']);
    expect(all.slow.kcal).toBe(2400);
    expect(all.fast.kcal).toBe(1990);
    expect(all.hard.deadline?.lateDays).toBe(4);
    expect(all.fast.deadline?.meets).toBe(false);
  });

  it('starts at today’s weight, reaches the target at the ETA and stays there', () => {
    const p = planSummary(persona);
    const path = planWeightPath(p, persona, 24);
    expect(path.points).toHaveLength(25);
    expect(path.points[0]).toEqual({ day: 0, kg: 74 });
    expect(path.spanDays).toBeCloseTo(66 * 1.08, 6);
    expect(path.points[24]!.kg).toBe(67);
    const mid = path.points.find((x) => x.day > 30)!;
    expect(mid.kg).toBeCloseTo(74 - (0.74 * mid.day) / 7, 6);
  });

  it('a long "Cấp tốc" plan stays flat during the diet break', () => {
    const p = planSummary({ ...persona, targetWeightKg: 60, targetDate: null });
    const path = planWeightPath(p, { weightKg: 74, targetWeightKg: 60 }, 1000);
    const at = (day: number) => path.points.reduce((a, b) => (Math.abs(b.day - day) < Math.abs(a.day - day) ? b : a));
    expect(at(90).kg).toBeCloseTo(at(95).kg, 1);
    expect(at(84).kg).toBeCloseTo(74 - 8.88, 1);
  });
});
