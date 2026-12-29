import { coach } from '@aurafit/core';

import { provisionalScore } from '../insights';
import {
  buildScoreRows,
  excellentStatus,
  fragmentReward,
  missingParts,
  noScoreReason,
  scoreHeadline,
  shownCoverage,
  viewFromClosedRow,
  viewFromProvisional,
  type DailyScoreRow,
  type ScoreRow,
} from '../scoreBreakdown';

const TARGET = { kcal: 2150, proteinG: 140, sugarG: 50 };
const BASE: coach.DayFacts = {
  mealsLogged: 3,
  kcalIn: 2100,
  proteinG: 140,
  sugarG: 20,
  target: TARGET,
  kcalFloor: 1500,
  sleepMin: 480,
  sleepTargetMin: 420,
  waterMl: 2600,
  waterTargetMl: 2600,
  workouts: { scheduled: 0, completed: 0 },
  tasks: { scheduled: 2, completed: 2 },
  weighInDue: false,
  weighed: false,
};
const NO_FOOD = { mealsLogged: 0, kcalIn: 0, proteinG: 0, sugarG: 0 };

function rowsFor(patch: Partial<coach.DayFacts>, freeDay: coach.FreeDayKind = 'none') {
  const facts = { ...BASE, ...patch };
  const p = provisionalScore({ strictness: 'standard', freeDay, facts });
  const view = viewFromProvisional('2026-12-10', p.score, freeDay, facts);
  const rows = buildScoreRows(view);
  const by = Object.fromEntries(rows.map((r) => [r.pillar, r])) as Record<coach.Pillar, ScoreRow>;
  return { p, view, rows, by };
}
const sumOf = (rows: readonly ScoreRow[], key: 'pts' | 'max') => rows.reduce((s, r) => s + r[key], 0);

/** A closed day; `record` and `breakdown` patch what the server stored. */
const row = (
  patch: Partial<DailyScoreRow> = {},
  record: Record<string, unknown> = {},
  breakdown: Record<string, unknown> = {},
): DailyScoreRow => ({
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
      ...record,
    },
    detail: { nutrition: { logged: 15, kcal: 15, protein: 0, sugar: 3 }, sleep: { duration: 12, wake: 8 } },
    tasks_redistributed: false,
    free_day: 'none',
    ...breakdown,
  } as DailyScoreRow['breakdown'],
  ...patch,
});
/** A closed day without food, as close-day writes it. */
const emptyDay = (record: Record<string, unknown> = {}) =>
  viewFromClosedRow(
    row({ total: 0, result: 'incomplete', nutrition_pts: 0 }, { missing: ['nutrition', 'sleep'], ...record }, { coverage_pct: 40 }),
  );

describe('buildScoreRows (provisional)', () => {
  it('shows exactly the core pillar points, which add up to the total', () => {
    const { p, rows } = rowsFor({ waterMl: 1300, sleepMin: 400 });
    for (const r of rows) expect(r.pts).toBe(p.score.pillars[r.pillar]);
    expect(sumOf(rows, 'pts') - p.score.penaltyPts).toBe(p.total);
    expect(rows.map((r) => r.pillar)).toEqual(['nutrition', 'sleep', 'training', 'water', 'tasks', 'weight']);
  });

  it('gives a perfect day full rows and nothing left to gain', () => {
    const { rows, view } = rowsFor({});
    expect(rows.map((r) => r.max)).toEqual([40, 20, 15, 10, 10, 5]);
    expect(rows.every((r) => r.pts === r.max && r.gain === 0 && r.tip?.code === 'full')).toBe(true);
    expect(scoreHeadline(view, rows)).toMatchObject({ toPass: 0, canGain: 0 });
  });

  it('tells how much more to eat when under the kcal range and counts kcal + protein as reachable', () => {
    const n = rowsFor({ kcalIn: 1600, proteinG: 100 }).by.nutrition;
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
    const { by } = rowsFor({ mealsLogged: 1, sugarG: 80 });
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_log', params: { meals: 2 } });
    expect(by.nutrition.gain).toBe(coach.NUTRITION_PTS.logged);
    expect(by.nutrition.max - by.nutrition.pts).toBe(coach.NUTRITION_PTS.logged + coach.NUTRITION_PTS.sugar);
  });

  it('cannot regain kcal points once over the range', () => {
    const { by } = rowsFor({ kcalIn: 2600 });
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_kcal_over', params: { pct: 10 } });
    expect(by.nutrition.gain).toBe(0);
    expect(by.nutrition.action).toBeNull();
  });

  it('flags eating below the safety floor', () => {
    const { by, view } = rowsFor({ kcalIn: 1400, target: { ...TARGET, kcal: 1450 } });
    expect(view.criteria.belowFloor).toBe(true);
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_floor', params: { kcal: 1500 } });
  });

  it('marks kcal and sugar as passed automatically on a valid free day', () => {
    const { by } = rowsFor({ kcalIn: 3200, sugarG: 90 }, 'quota');
    const kcal = by.nutrition.checks.find((c) => c.code === 'kcal')!;
    const sugar = by.nutrition.checks.find((c) => c.code === 'sugar')!;
    expect(kcal).toMatchObject({ met: true, auto: true, pts: coach.NUTRITION_PTS.kcal });
    expect(sugar).toMatchObject({ met: true, auto: true });
    expect(by.nutrition.pts).toBe(coach.PILLAR_MAX.nutrition);
  });

  it('cannot change a short night any more: tonight counts for tomorrow', () => {
    const short = rowsFor({ sleepMin: 300 }).by.sleep;
    expect(short).toMatchObject({ gain: 0, action: null });
    expect(short.tip).toEqual({ code: 'sleep_tonight', params: { min: 420 } });
    expect(short.reason).toEqual({ code: 'sleep_facts', params: { min: 300, target: 420 } });
  });

  it('counts an unfinished scheduled session as reachable', () => {
    const { by } = rowsFor({ workouts: { scheduled: 1, completed: 0 } });
    expect(by.training).toMatchObject({ pts: 0, max: 15, gain: 15, action: 'train' });
    expect(by.training.reason).toEqual({ code: 'training_facts', params: { done: 0, scheduled: 1 } });
    expect(rowsFor({}).by.training.reason.code).toBe('training_rest');
  });

  it('suggests the rest of the water and the open habits', () => {
    const { water } = rowsFor({ waterMl: 1300 }).by;
    expect(water).toMatchObject({ pts: 5, gain: 5, action: 'add_water' });
    expect(water.tip).toEqual({ code: 'water_more', params: { ml: 1300 } });

    const { tasks } = rowsFor({ tasks: { scheduled: 4, completed: 1 } }).by;
    expect(tasks).toMatchObject({ gain: tasks.max - tasks.pts, action: 'open_tasks' });
    expect(tasks.tip).toEqual({ code: 'tasks_more', params: { left: 3 } });
  });

  it('explains redistributed task points when no habits are scheduled', () => {
    const { by, view, rows } = rowsFor({ tasks: { scheduled: 0, completed: 0 } });
    expect(view.tasksRedistributed).toBe(true);
    expect(by.tasks).toMatchObject({ pts: 0, max: 0, gain: 0 });
    expect(by.tasks.tip?.code).toBe('tasks_none');
    expect(sumOf(rows, 'max')).toBe(100);
    expect(sumOf(rows, 'pts')).toBe(100);
  });

  it('applies the free-day penalty and caps what can still be gained at 100', () => {
    const { p, view, rows } = rowsFor({ kcalIn: 1600, workouts: { scheduled: 1, completed: 0 } }, 'excess');
    expect(view.penaltyPts).toBe(coach.rulesFor('standard').excessFreeDayPenalty);
    const head = scoreHeadline(view, rows);
    expect(head.canGain).toBeLessThanOrEqual(100 - p.score.total);
    expect(head.toPass).toBe(Math.max(0, 70 - p.score.total));
  });
});

describe('parts that were not logged', () => {
  it('leaves them out: no points, none lost, and the way to log them', () => {
    const { by, rows, view } = rowsFor({ sleepMin: null, waterMl: 0, weighInDue: true });
    for (const part of [by.sleep, by.water, by.weight]) {
      expect(part).toMatchObject({ pts: 0, max: 0, gain: 0, reason: { code: 'not_logged' }, checks: [] });
    }
    expect([by.sleep.action, by.water.action, by.weight.action]).toEqual(['log_sleep', 'add_water', 'log_weight']);
    expect(scoreHeadline(view, rows).canGain).toBe(0);
  });

  it('uses the maxima of the score for "x/y", the bars and the points still to gain', () => {
    const { by, rows, p, view } = rowsFor({
      kcalIn: 1600,
      sleepMin: null,
      waterMl: 0,
      workouts: { scheduled: 1, completed: 0 },
    });
    const maxes = coach.pillarMaxes(['sleep', 'water']);
    expect([by.nutrition.max, by.training.max, by.tasks.max, by.weight.max]).toEqual([
      maxes.nutrition,
      maxes.training,
      maxes.tasks,
      maxes.weight,
    ]);
    expect(maxes.nutrition).toBeGreaterThan(coach.PILLAR_MAX.nutrition);
    expect(sumOf(rows, 'max')).toBe(100);
    expect(sumOf(rows, 'pts')).toBe(p.total);
    // Finishing the session gives all of the training points of this day, not the usual 15.
    expect(by.training.gain).toBe(maxes.training);
    expect(scoreHeadline(view, rows).canGain).toBe(by.nutrition.gain + by.training.gain);
  });

  it('also spreads the points of a day without habits', () => {
    const { rows, by } = rowsFor({ sleepMin: null, tasks: { scheduled: 0, completed: 0 } });
    expect(by.nutrition.max).toBe(coach.pillarMaxes(['sleep', 'tasks']).nutrition);
    expect(by.tasks).toMatchObject({ max: 0, reason: { code: 'tasks_none' } });
    expect(sumOf(rows, 'pts')).toBe(100);
  });

  it('asks for a weight when water was logged without a target', () => {
    const { by, view } = rowsFor({ waterTargetMl: null });
    expect(by.water).toMatchObject({ pts: 0, max: 0, gain: 0, action: 'log_weight', reason: { code: 'water_no_target' } });
    expect(by.water.tip?.code).toBe('water_target');
    // The water is there; what is not logged is the weight behind its target.
    expect(missingParts(view)).toEqual(['weight']);
    expect(missingParts(rowsFor({ waterMl: 0, waterTargetMl: null }).view)).toEqual(['water', 'weight']);
  });

  it('never shows more points than the maximum, whatever is left out', () => {
    for (const sleepMin of [null, 480]) {
      for (const waterMl of [0, 900, 2600]) {
        for (const weighInDue of [false, true]) {
          for (const total of [0, 2, 3]) {
            const { rows, p } = rowsFor({ sleepMin, waterMl, weighInDue, tasks: { scheduled: total, completed: total } });
            expect(rows.every((r) => r.pts <= r.max && r.gain >= 0)).toBe(true);
            expect(sumOf(rows, 'pts')).toBe(p.total);
          }
        }
      }
    }
  });

  it('says when a fully met pillar was rounded down so the parts add up', () => {
    const { by } = rowsFor({ sleepMin: null, waterMl: 0, kcalIn: 1600, tasks: { scheduled: 1, completed: 0 } });
    expect(by.training).toMatchObject({ pts: 21, max: 22, gain: 0 });
    expect(by.training.tip).toEqual({ code: 'full_rounded', params: { pts: 21, max: 22 } });
  });
});

describe('a day without a score (provisional)', () => {
  it('has no total, no distance to a pass and nothing to gain before the first meal', () => {
    const { view, rows, by } = rowsFor({ ...NO_FOOD, waterMl: 1300, workouts: { scheduled: 1, completed: 0 } });
    expect(view.total).toBeNull();
    expect(scoreHeadline(view, rows)).toMatchObject({ toPass: null, canGain: 0 });
    expect(rows.every((r) => r.gain === 0)).toBe(true);
    // What was logged keeps its plain points; the ways to log more stay.
    expect(by.water).toMatchObject({ pts: 5, max: 10, action: 'add_water' });
    expect(by.training).toMatchObject({ pts: 0, max: 15, action: 'train' });
    expect(by.nutrition).toMatchObject({ max: 0, action: 'log_food', reason: { code: 'nutrition_none' } });
    expect(by.nutrition.tip).toEqual({ code: 'nutrition_log', params: { meals: 2 } });
  });

  it('asks to set up targets when there are none', () => {
    const { by, view } = rowsFor({ target: null });
    expect(view.total).toBeNull();
    expect(by.nutrition).toMatchObject({ pts: 0, max: 0, action: null, reason: { code: 'nutrition_no_target' } });
    expect(by.nutrition.tip?.code).toBe('nutrition_target');
    expect(rowsFor({ ...NO_FOOD, target: null }).by.nutrition).toMatchObject({
      action: 'log_food',
      reason: { code: 'nutrition_none' },
      tip: { code: 'nutrition_target' },
    });
  });
});

describe('excellentStatus', () => {
  const status = (patch: Partial<coach.DayFacts>) => excellentStatus(rowsFor(patch).view);

  it('is reached only when the result says so', () => {
    expect(status({})).toEqual({ kind: 'reached' });
    expect(excellentStatus(viewFromClosedRow(row({ total: 96, result: 'excellent' })))).toEqual({ kind: 'reached' });
  });

  it('counts the points left below the threshold', () => {
    const { p, view } = rowsFor({ kcalIn: 1600, proteinG: 60 });
    expect(p.score.total).toBeLessThan(95);
    expect(excellentStatus(view)).toEqual({ kind: 'points_left', points: 95 - p.score.total });
  });

  it('asks for sleep and water when the points alone are enough', () => {
    expect(rowsFor({ sleepMin: null, waterMl: 0 }).view).toMatchObject({ total: 100, result: 'pass' });
    expect(status({ sleepMin: null, waterMl: 0 })).toEqual({ kind: 'log_first', parts: ['sleep', 'water'] });
    expect(status({ sleepMin: null })).toEqual({ kind: 'log_first', parts: ['sleep'] });
  });

  it('does not ask for a weigh-in that is only due, except when the water target waits for it', () => {
    expect(status({ weighInDue: true })).toEqual({ kind: 'reached' });
    expect(status({ sleepMin: null, weighInDue: true })).toEqual({ kind: 'log_first', parts: ['sleep'] });
    expect(status({ waterTargetMl: null })).toEqual({ kind: 'log_first', parts: ['weight'] });
    expect(status({ waterTargetMl: null, waterMl: 0 })).toEqual({ kind: 'log_first', parts: ['water', 'weight'] });
  });

  it('names what a closed day did not have, and says nothing about a day without a score', () => {
    const closed = viewFromClosedRow(row({ total: 100, result: 'pass' }, { missing: ['sleep', 'weight'] }, { coverage_pct: 75 }));
    expect(excellentStatus(closed)).toEqual({ kind: 'log_first', parts: ['sleep'] });
    expect(status(NO_FOOD)).toBeNull();
  });
});

describe('noScoreReason', () => {
  const none = { kcalIn: 0, target: TARGET };
  const some = { kcalIn: 1800, target: TARGET };

  it('is silent when the day has a score', () => {
    expect(noScoreReason(rowsFor({}).view, '2026-12-10', some)).toBeNull();
    expect(noScoreReason(viewFromClosedRow(row()), '2026-12-10', some)).toBeNull();
  });

  it('waits for the first meal while the day is open', () => {
    expect(noScoreReason(rowsFor(NO_FOOD).view, '2026-12-10', none)).toBe('first_meal');
    expect(noScoreReason(rowsFor({ target: null }).view, '2026-12-10', { ...some, target: null })).toBe('no_target');
  });

  it('offers to log a closed day through day + 7, then only states it', () => {
    expect(noScoreReason(emptyDay(), '2026-12-10', none)).toBe('log_late');
    expect(noScoreReason(emptyDay(), '2026-12-16', none)).toBe('log_late');
    expect(noScoreReason(emptyDay(), '2026-12-17', none)).toBe('nothing_logged');
  });

  it('says that late food is counted tonight, or came too late', () => {
    expect(noScoreReason(emptyDay(), '2026-12-10', some)).toBe('logged_late');
    expect(noScoreReason(emptyDay(), '2026-12-17', some)).toBe('logged_too_late');
  });

  it('does not ask for more on a rest day', () => {
    expect(noScoreReason(emptyDay({ restMode: true }), '2026-12-10', none)).toBe('nothing_logged');
  });

  it('gives the food row of a closed day the same answer', () => {
    const food = (today: string, now: Parameters<typeof noScoreReason>[2]) =>
      buildScoreRows(emptyDay(), noScoreReason(emptyDay(), today, now))[0]!.reason.code;
    expect(food('2026-12-10', none)).toBe('nutrition_none');
    expect(food('2026-12-10', some)).toBe('nutrition_late');
    expect(food('2026-12-17', some)).toBe('nutrition_too_late');
    expect(food('2026-12-10', { ...some, target: null })).toBe('nutrition_no_target');
  });
});

describe('viewFromClosedRow', () => {
  it('works out an unknown result with the parts nobody logged, so it is not excellent by points alone', () => {
    const result = (missing?: coach.Pillar[]) =>
      viewFromClosedRow(row({ total: 97, result: 'unknown' }, missing ? { missing } : {})).result;
    expect(result(['sleep'])).toBe('pass');
    expect(result(['water', 'weight'])).toBe('pass');
    expect(result(['weight'])).toBe('excellent');
    expect(result()).toBe('excellent');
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
    expect(rows[3]!.tip?.code).toBe('water_more_generic');
    expect(scoreHeadline(view, rows).canGain).toBe(0);
  });

  it('shows a day closed before "not logged" was stored as before, without a completeness line', () => {
    const view = viewFromClosedRow(row({ sleep_pts: 0, weight_pts: 0, total: 59 }, {}, {}));
    expect(view).toMatchObject({ total: 59, missing: null, coveragePct: null, restMode: false });
    expect(shownCoverage(view)).toBeNull();
    expect(missingParts(view)).toEqual([]);
    expect(buildScoreRows(view).map((r) => r.max)).toEqual([40, 20, 15, 10, 10, 5]);
  });

  it('reads what was missing and how much of the score rests on logged data', () => {
    const maxes = coach.pillarMaxes(['sleep', 'weight']);
    const view = viewFromClosedRow(
      row({ sleep_pts: 0, weight_pts: 0, total: 80 }, { missing: ['weight', 'sleep', 'unknown'] }, { coverage_pct: 75 }),
    );
    expect(view.missing).toEqual(['sleep', 'weight']);
    expect(shownCoverage(view)).toBe(75);
    expect(missingParts(view)).toEqual(['sleep', 'weight']);
    const rows = buildScoreRows(view);
    expect(rows[0]!.max).toBe(maxes.nutrition);
    expect(rows[1]).toMatchObject({ max: 0, reason: { code: 'not_logged' }, tip: null, action: null });
    expect(rows[5]).toMatchObject({ max: 0, reason: { code: 'not_logged' }, tip: null, action: null });
  });

  it('says nothing about completeness when everything was logged', () => {
    expect(shownCoverage(viewFromClosedRow(row({}, { missing: [] }, { coverage_pct: 100 })))).toBeNull();
  });

  it('never turns the stored 0 of a day without food into a score', () => {
    const view = emptyDay();
    expect(view).toMatchObject({ total: null, result: 'incomplete' });
    expect(shownCoverage(view)).toBeNull();
    const rows = buildScoreRows(view);
    expect(rows[0]).toMatchObject({ max: 0, gain: 0, action: null, reason: { code: 'nutrition_none' } });
    expect(rows[3]!.max).toBe(coach.PILLAR_MAX.water);
    expect(scoreHeadline(view, rows)).toMatchObject({ toPass: null, canGain: 0 });
    expect(excellentStatus(view)).toBeNull();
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

describe('fragmentReward', () => {
  /** An excellent day closed by the real engine with this wallet the night before. */
  const closed = (shields: number, shieldFragments: number, restMode = false) => {
    const { state } = coach.createInitialCoachState('2026-12-01');
    const { score, events } = coach.closeDay(
      { ...state, shields, shieldFragments },
      { localDate: '2026-12-09', settings: { strictness: 'standard' }, score: coach.dayScoreData(BASE), restMode },
    );
    expect(score.result).toBe('excellent');
    return row({}, {}, { events });
  };

  it('tells a new fragment from the one that completed a shield', () => {
    expect(fragmentReward(closed(1, 1))).toBe('fragment');
    expect(fragmentReward(closed(1, 2))).toBe('shield');
  });

  it('claims nothing on a rest day, with a full wallet or when the row does not say', () => {
    expect(fragmentReward(closed(1, 1, true))).toBeNull();
    expect(fragmentReward(closed(coach.MAX_SHIELDS, 2))).toBeNull();
    expect(fragmentReward(row())).toBeNull();
  });
});
