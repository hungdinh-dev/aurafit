import { coach } from '@aurafit/core';

import { provisionalScore, type ProvisionalScoreInput } from '../insights';
import {
  buildScoreRows,
  pillarMaxes,
  scoreHeadline,
  viewFromClosedRow,
  viewFromProvisional,
  type DailyScoreRow,
  type ScoreFacts,
  type ScoreRow,
} from '../scoreBreakdown';

const BASE: ProvisionalScoreInput = {
  strictness: 'standard',
  isFreeDay: false,
  nutrition: {
    mealsLogged: 3,
    kcalIn: 2100,
    kcalTarget: 2150,
    kcalFloor: 1500,
    proteinG: 140,
    proteinTargetG: 140,
    sugarG: 20,
    sugarLimitG: 50,
  },
  sleepMin: 480,
  sleepTargetMin: 420,
  waterMl: 2600,
  waterTargetMl: 2600,
  tasks: { scheduled: 2, completed: 2 },
  workout: { scheduled: 0, completed: 0 },
  weight: { weighInDue: false, weighed: false },
};

function factsOf(i: ProvisionalScoreInput): ScoreFacts {
  return {
    mealsLogged: i.nutrition?.mealsLogged ?? 0,
    kcalIn: i.nutrition?.kcalIn ?? 0,
    kcalTarget: i.nutrition?.kcalTarget ?? null,
    kcalFloor: i.nutrition?.kcalFloor ?? null,
    proteinG: i.nutrition?.proteinG ?? 0,
    proteinTargetG: i.nutrition?.proteinTargetG ?? null,
    sugarG: i.nutrition?.sugarG ?? 0,
    sugarLimitG: i.nutrition?.sugarLimitG ?? null,
    sleepMin: i.sleepMin,
    sleepTargetMin: i.sleepTargetMin,
    waterMl: i.waterMl,
    waterTargetMl: i.waterTargetMl,
  };
}

function rowsFor(patch: Partial<ProvisionalScoreInput>) {
  const input = { ...BASE, ...patch };
  const p = provisionalScore(input);
  const view = viewFromProvisional('2026-12-10', p.score, p.input.freeDay, factsOf(input));
  const rows = buildScoreRows(view);
  const by = Object.fromEntries(rows.map((r) => [r.pillar, r])) as Record<coach.Pillar, ScoreRow>;
  return { p, view, rows, by };
}

describe('pillarMaxes', () => {
  it('uses the nominal maxima when tasks are scheduled', () => {
    expect(pillarMaxes(false)).toEqual({ ...coach.PILLAR_MAX });
  });

  it('spreads the task points over the other pillars without tasks, still summing to 100', () => {
    const m = pillarMaxes(true);
    expect(m.tasks).toBe(0);
    expect(Object.values(m).reduce((a, b) => a + b, 0)).toBe(100);
    expect(m.nutrition).toBeGreaterThan(coach.PILLAR_MAX.nutrition);
  });
});

describe('buildScoreRows (provisional)', () => {
  it('shows exactly the core pillar points, which add up to the total', () => {
    const { p, rows } = rowsFor({ waterMl: 1300, sleepMin: 400 });
    for (const r of rows) expect(r.pts).toBe(p.score.pillars[r.pillar]);
    expect(rows.reduce((s, r) => s + r.pts, 0) - p.score.penaltyPts).toBe(p.total);
    expect(rows.map((r) => r.pillar)).toEqual(['nutrition', 'sleep', 'training', 'water', 'tasks', 'weight']);
  });

  it('gives a perfect day full rows and nothing left to gain', () => {
    const { rows, view } = rowsFor({});
    expect(rows.every((r) => r.pts === r.max && r.gain === 0 && r.tip.code === 'full')).toBe(true);
    expect(scoreHeadline(view, rows)).toMatchObject({ toPass: 0, toExcellent: 0, canGain: 0 });
  });

  it('tells how much more to eat when under the kcal range and counts kcal + protein as reachable', () => {
    const { by } = rowsFor({
      nutrition: { ...BASE.nutrition!, kcalIn: 1600, proteinG: 100 },
    });
    const n = by.nutrition;
    // standard: ±10 % of 2150 → from 1935 kcal
    expect(n.tip).toEqual({ code: 'nutrition_kcal_under', params: { kcal: 335, pct: 10 } });
    expect(n.gain).toBe(coach.NUTRITION_PTS.kcal + coach.NUTRITION_PTS.protein);
    expect(n.action).toBe('log_food');
    expect(n.checks.map((c) => [c.code, c.met])).toEqual([
      ['logged', true],
      ['kcal', false],
      ['protein', false],
      ['sugar', true],
    ]);
    expect(n.reason).toEqual({ code: 'nutrition_facts', params: { meals: 3, kcal: 1600, target: 2150 } });
  });

  it('asks for more meals first and never counts sugar over the limit as reachable', () => {
    const { by } = rowsFor({ nutrition: { ...BASE.nutrition!, mealsLogged: 1, sugarG: 80 } });
    expect(by.nutrition.tip.code).toBe('nutrition_log');
    expect(by.nutrition.tip.params).toEqual({ meals: 2 });
    expect(by.nutrition.gain).toBe(coach.NUTRITION_PTS.logged);
    expect(by.nutrition.max - by.nutrition.pts).toBe(coach.NUTRITION_PTS.logged + coach.NUTRITION_PTS.sugar);
  });

  it('cannot regain kcal points once over the range', () => {
    const { by } = rowsFor({ nutrition: { ...BASE.nutrition!, kcalIn: 2600 } });
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_kcal_over', params: { pct: 10 } });
    expect(by.nutrition.gain).toBe(0);
    expect(by.nutrition.action).toBeNull();
  });

  it('flags eating below the safety floor', () => {
    const { by, view } = rowsFor({ nutrition: { ...BASE.nutrition!, kcalIn: 1400, kcalTarget: 1450 } });
    expect(view.criteria.belowFloor).toBe(true);
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_floor', params: { kcal: 1500 } });
  });

  it('asks to set up targets when there are none', () => {
    const { by } = rowsFor({ nutrition: null });
    expect(by.nutrition.pts).toBe(0);
    expect(by.nutrition.tip.code).toBe('nutrition_target');
    expect(by.nutrition.reason.code).toBe('nutrition_no_target');
    expect(by.nutrition.gain).toBe(0);
  });

  it('marks kcal and sugar as passed automatically on a valid free day', () => {
    const { by } = rowsFor({ freeDay: 'quota', nutrition: { ...BASE.nutrition!, kcalIn: 3200, sugarG: 90 } });
    const kcal = by.nutrition.checks.find((c) => c.code === 'kcal')!;
    const sugar = by.nutrition.checks.find((c) => c.code === 'sugar')!;
    expect(kcal).toMatchObject({ met: true, auto: true, pts: coach.NUTRITION_PTS.kcal });
    expect(sugar).toMatchObject({ met: true, auto: true });
    expect(by.nutrition.pts).toBe(coach.PILLAR_MAX.nutrition);
  });

  it('only lets a missing sleep log add points; a short night waits for tonight', () => {
    const missing = rowsFor({ sleepMin: null }).by.sleep;
    expect(missing).toMatchObject({ pts: 0, gain: coach.PILLAR_MAX.sleep, action: 'log_sleep' });
    expect(missing.tip.code).toBe('sleep_log');
    expect(missing.reason.code).toBe('sleep_none');

    const short = rowsFor({ sleepMin: 300 }).by.sleep;
    expect(short.gain).toBe(0);
    expect(short.tip).toEqual({ code: 'sleep_tonight', params: { min: 420 } });
    expect(short.reason).toEqual({ code: 'sleep_facts', params: { min: 300, target: 420 } });
  });

  it('counts an unfinished scheduled session as reachable', () => {
    const { by } = rowsFor({ workout: { scheduled: 1, completed: 0 } });
    expect(by.training).toMatchObject({ pts: 0, max: 15, gain: 15, action: 'train' });
    expect(by.training.reason).toEqual({ code: 'training_facts', params: { done: 0, scheduled: 1 } });
    expect(rowsFor({}).by.training.reason.code).toBe('training_rest');
  });

  it('suggests water or a weigh-in for the water target', () => {
    const short = rowsFor({ waterMl: 1300 }).by.water;
    expect(short).toMatchObject({ pts: 5, gain: 5, action: 'add_water' });
    expect(short.tip).toEqual({ code: 'water_more', params: { ml: 1300 } });

    const noTarget = rowsFor({ waterTargetMl: null }).by.water;
    expect(noTarget).toMatchObject({ pts: 0, gain: 0, action: 'log_weight' });
    expect(noTarget.tip.code).toBe('water_target');
  });

  it('explains redistributed task points when no habits are scheduled', () => {
    const { by, view, rows } = rowsFor({ tasks: { scheduled: 0, completed: 0 } });
    expect(view.tasksRedistributed).toBe(true);
    expect(by.tasks).toMatchObject({ pts: 0, max: 0, gain: 0 });
    expect(by.tasks.tip.code).toBe('tasks_none');
    expect(rows.reduce((s, r) => s + r.max, 0)).toBe(100);
    expect(rows.reduce((s, r) => s + r.pts, 0)).toBe(100);
  });

  it('says when a fully met pillar was rounded down so the parts add up (preview day)', () => {
    const { by, rows, p } = rowsFor({
      nutrition: null,
      sleepMin: null,
      waterTargetMl: null,
      tasks: { scheduled: 0, completed: 0 },
    });
    expect(rows.reduce((s, r) => s + r.pts, 0)).toBe(p.total);
    expect(by.weight).toMatchObject({ pts: 5, max: 6 });
    expect(by.weight.tip).toEqual({ code: 'full_rounded', params: { pts: 5, max: 6 } });
    expect(by.training.tip.code).toBe('full');
  });

  it('counts open habits and a due weigh-in as reachable', () => {
    const { by } = rowsFor({ tasks: { scheduled: 4, completed: 1 }, weight: { weighInDue: true, weighed: false } });
    expect(by.tasks).toMatchObject({ gain: by.tasks.max - by.tasks.pts, action: 'open_tasks' });
    expect(by.tasks.tip).toEqual({ code: 'tasks_more', params: { left: 3 } });
    expect(by.weight).toMatchObject({ pts: 0, gain: 5, action: 'log_weight' });
    expect(by.weight.reason.code).toBe('weight_missed');
  });

  it('applies the free-day penalty and caps what can still be gained at 100', () => {
    const { view, rows } = rowsFor({ freeDay: 'excess', nutrition: null, waterMl: 0 });
    expect(view.penaltyPts).toBe(coach.rulesFor('standard').excessFreeDayPenalty);
    const head = scoreHeadline(view, rows);
    expect(head.canGain).toBeLessThanOrEqual(100 - view.total);
    expect(head.toPass).toBe(Math.max(0, 70 - view.total));
  });
});

describe('viewFromClosedRow', () => {
  const row = (patch: Partial<DailyScoreRow> = {}): DailyScoreRow => ({
    user_id: 'u',
    local_date: '2026-12-09',
    nutrition_pts: 33,
    sleep_pts: 20,
    training_pts: 15,
    water_pts: 6,
    tasks_pts: 5,
    weight_pts: 5,
    penalty_pts: 0,
    total: 84,
    result: 'pass',
    strictness: 'standard',
    is_free_day: false,
    shield_used: false,
    closed_at: '2026-12-09T20:05:00Z',
    breakdown: {
      engine: 'core',
      record: {
        localDate: '2026-12-09',
        criteria: {
          loggedFullDay: true,
          kcalInRange: true,
          proteinMet: false,
          sugarMet: true,
          belowFloor: false,
          sleepMet: true,
          wakeOnTime: null,
          bedtimeOk: null,
          waterMet: false,
          workoutsScheduled: 1,
          workoutsCompleted: 1,
          tasksScheduled: 2,
          tasksCompleted: 1,
          weighed: null,
        },
      },
      detail: { nutrition: { logged: 15, kcal: 15, protein: 0, sugar: 3 }, sleep: { duration: 12, wake: 8 } },
      tasks_redistributed: false,
      free_day: 'none',
    },
    ...patch,
  });

  it('shows the stored server points and criteria, with nothing reachable any more', () => {
    const view = viewFromClosedRow(row());
    expect(view.status).toBe('closed');
    const rows = buildScoreRows(view);
    expect(rows.map((r) => r.pts)).toEqual([33, 20, 15, 6, 5, 5]);
    expect(rows.every((r) => r.gain === 0 && r.action === null)).toBe(true);
    const n = rows[0]!;
    expect(n.reason).toEqual({ code: 'nutrition_closed', params: { met: 3, of: 4 } });
    expect(n.tip).toEqual({ code: 'nutrition_protein_range', params: { pct: 90 } });
    expect(rows[3]!.reason.code).toBe('water_closed_short');
    expect(rows[3]!.tip.code).toBe('water_more_generic');
    expect(scoreHeadline(view, rows).canGain).toBe(0);
  });

  it('tolerates rows without breakdown (older rows) and derives the free day', () => {
    const view = viewFromClosedRow(row({ breakdown: {}, is_free_day: true, tasks_pts: 0 }));
    expect(view.freeDay).toBe('quota');
    expect(view.tasksRedistributed).toBe(true);
    expect(view.criteria.workoutsScheduled).toBe(0);
    expect(view.detail.nutrition.kcal).toBe(coach.NUTRITION_PTS.kcal);
    expect(() => buildScoreRows(view)).not.toThrow();

    const penalised = viewFromClosedRow(row({ breakdown: null as unknown as DailyScoreRow['breakdown'], penalty_pts: 5, result: 'weird', total: 50 }));
    expect(penalised.freeDay).toBe('excess');
    expect(penalised.result).toBe('fail');
  });
});
