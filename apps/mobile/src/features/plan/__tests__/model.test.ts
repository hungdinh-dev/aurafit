import { nutrition } from '@aurafit/core';

import { SOURCES, accountPlanInput, activityDays, chartModel, sourceNumber, type AccountPlanSource } from '../model';

const TODAY = '2026-12-12';

/** NUT-17 persona: man 28 y, 172 cm, 74 kg, moderate activity, recomp "Tập lại", 74 → 67 kg. */
const account: AccountPlanSource = {
  profile: {
    sex: 'male',
    birth_date: '1998-06-01',
    height_cm: 172,
    activity_level: 'moderate',
    experience_level: 'intermediate',
    body_fat_pct: null,
  },
  weightKg: 74,
  goal: { goal_type: 'recomp', pace: 'hard', target_weight_kg: 67, target_date: '2027-02-12' },
  targets: { tdee_kcal: 2600, kcal: 2200, adaptive: false },
};

describe('sources', () => {
  it('numbers the 14 sources in order, each with an https link', () => {
    expect(SOURCES).toHaveLength(14);
    expect(sourceNumber('mifflin')).toBe(1);
    expect(sourceNumber('hacker')).toBe(14);
    expect(new Set(SOURCES.map((s) => s.key)).size).toBe(14);
    for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//);
  });
});

describe('activityDays', () => {
  const body = { weightKg: 74, bmrKcal: 1680, age: 28 };

  it('persona examples: weights 0 · run 10 km +300 · cycle 20 km +190 · cycle 60 km +500', () => {
    const r = activityDays(body, { program: { daysPerWeek: 4, sessionMinutes: 60 }, survey: null });
    expect(r.usualKcal).toBe(110);
    expect(r.sessions).toBe(4);
    expect(r.kind).toBe('gym');
    expect(r.days.map((d) => [d.key, d.bonusKcal])).toEqual([
      ['gym', 0],
      ['run10', 300],
      ['cycle20', 190],
      ['cycle60', 500],
    ]);
    expect(r.days.find((d) => d.key === 'cycle60')?.capped).toBe(true);
  });

  it('uses the survey week when there is no program: 3 gym days', () => {
    const four = activityDays(body, { program: { daysPerWeek: 4, sessionMinutes: 60 }, survey: null });
    const r = activityDays(body, { program: null, survey: { kinds: ['gym'], days: [1, 3, 5] } });
    expect(r.sessions).toBe(3);
    expect(r.kind).toBe('gym');
    expect(r.usualKcal).toBeGreaterThan(0);
    expect(r.usualKcal).toBeLessThan(four.usualKcal);
  });

  it('cardio-only survey plans "other"; nothing planned leaves the usual day at 0', () => {
    expect(activityDays(body, { program: null, survey: { kinds: ['cardio'], days: [2, 4] } }).kind).toBe('other');
    const none = activityDays(body, { program: null, survey: { kinds: ['none'], days: [] } });
    expect(none).toMatchObject({ sessions: 0, kind: null, usualKcal: 0 });
    // Every example is then all extra: a 60-min weights day earns a bonus too.
    expect(none.days.find((d) => d.key === 'gym')!.bonusKcal).toBeGreaterThan(0);
  });
});

describe('accountPlanInput', () => {
  it('builds the plan input from the saved profile, weight, goal and TDEE', () => {
    const input = accountPlanInput(account, TODAY)!;
    expect(input).toMatchObject({
      sex: 'male',
      ageYears: 28,
      weightKg: 74,
      goal: 'recomp',
      pace: 'hard',
      experience: 'intermediate',
      tdeeKcal: null, // formula TDEE: the stored one is not measured
      targetWeightKg: 67,
      targetDate: '2027-02-12',
      startDate: TODAY,
    });
    expect(nutrition.planSummary(input).kcal).toBe(1790);
  });

  it('compares another pace, keeps a measured TDEE and drops a past deadline', () => {
    const input = accountPlanInput(
      { ...account, goal: { ...account.goal!, target_date: '2026-12-01' }, targets: { tdee_kcal: 2500, kcal: 2100, adaptive: true } },
      TODAY,
      'medium',
    )!;
    expect(input.pace).toBe('medium');
    expect(input.tdeeKcal).toBe(2500);
    expect(input.targetDate).toBeNull();
  });

  it('returns null when something the formula needs is missing', () => {
    expect(accountPlanInput({ ...account, weightKg: null }, TODAY)).toBeNull();
    expect(accountPlanInput({ ...account, profile: { ...account.profile!, birth_date: null } }, TODAY)).toBeNull();
    expect(accountPlanInput({ ...account, goal: null }, TODAY)).toBeNull();
    expect(accountPlanInput({ ...account, profile: { ...account.profile!, activity_level: null } }, TODAY)).toBeNull();
  });

  it('maintain ignores a target weight', () => {
    const input = accountPlanInput({ ...account, goal: { goal_type: 'maintain', pace: 'auto', target_weight_kg: 70 } }, TODAY)!;
    expect(input.targetWeightKg).toBeNull();
  });
});

describe('chartModel', () => {
  const input = accountPlanInput(account, TODAY)!;
  const plan = nutrition.planSummary(input);
  const box = { width: 320, height: 170, padX: 16, padTop: 26, padBottom: 30 };

  it('draws the path from today down to the target inside the box', () => {
    const m = chartModel(plan, { weightKg: 74, targetWeightKg: 67 }, box);
    expect(m.line[0]!.x).toBe(16);
    expect(m.line[0]!.y).toBeCloseTo(m.yStart, 5);
    for (const p of m.line) {
      expect(p.x).toBeGreaterThanOrEqual(16);
      expect(p.x).toBeLessThanOrEqual(304);
      expect(p.y).toBeGreaterThanOrEqual(26);
      expect(p.y).toBeLessThanOrEqual(140);
    }
    expect(m.yTarget!).toBeGreaterThan(m.yStart);
    expect(m.eta!.y).toBe(m.yTarget);
  });

  it('band spans the ETA range and the deadline line sits after the ETA when on time', () => {
    const m = chartModel(plan, { weightKg: 74, targetWeightKg: 67 }, box);
    expect(m.band).toHaveLength(3);
    expect(m.band[1]!.x).toBeLessThan(m.eta!.x);
    expect(m.band[2]!.x).toBeGreaterThan(m.eta!.x);
    expect(m.xDeadline).not.toBeNull();
    expect(m.ticks.length).toBeGreaterThan(0);
    expect(m.ticks.length).toBeLessThanOrEqual(5);
  });

  it('maintain: flat line, no band, no target', () => {
    const p = nutrition.planSummary({ ...input, goal: 'maintain', targetWeightKg: null, targetDate: null });
    const m = chartModel(p, { weightKg: 74, targetWeightKg: null }, box);
    expect(m.band).toEqual([]);
    expect(m.yTarget).toBeNull();
    expect(new Set(m.line.map((pt) => Math.round(pt.y))).size).toBe(1);
  });
});
