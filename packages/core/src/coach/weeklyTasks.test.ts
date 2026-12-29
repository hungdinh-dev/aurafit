import { datesBetween } from '../time';
import { emptyFact, fullFact } from './testData';
import type { WeekFact } from './weekFacts';
import {
  MAX_WEEKLY_TASKS,
  WEEKLY_TASK_INFO,
  addableTask,
  bedtimeGoal,
  defaultWeeklyTasks,
  lighterTasks,
  parseWeeklyTasks,
  resolveWeeklyTasks,
  taskAlternatives,
  thinWeekTasks,
  weekTally,
  weeklyTaskProgress,
  type WeeklyTask,
  type WeeklyTaskCode,
} from './weeklyTasks';

const WEEK = datesBetween('2026-12-28', '2027-01-03');
const codes = (tasks: readonly WeeklyTask[]): WeeklyTaskCode[] => tasks.map((t) => t.code);
/** Does one day count for the task? */
const counts = (task: WeeklyTask, over: Partial<WeekFact>): boolean => weeklyTaskProgress(task, [emptyFact(WEEK[0]!, over)]).done === 1;
const of = (code: WeeklyTaskCode, atMin?: number): WeeklyTask => ({ code, target: WEEKLY_TASK_INFO[code].target, ...(atMin === undefined ? {} : { atMin }) });

describe('weeklyTaskProgress (PRG-07): which days count', () => {
  it('nothing logged counts for nothing', () => {
    for (const code of Object.keys(WEEKLY_TASK_INFO) as WeeklyTaskCode[]) expect(counts(of(code, 1395), {})).toBe(false);
  });

  it('a full day counts for everything', () => {
    for (const code of Object.keys(WEEKLY_TASK_INFO) as WeeklyTaskCode[]) expect(counts(of(code, 1395), fullFact(WEEK[0]!))).toBe(true);
  });

  it('protein: 90 % of the target, like the daily score; no target, no answer', () => {
    expect(counts(of('protein_days'), { proteinG: 126 })).toBe(true);
    expect(counts(of('protein_days'), { proteinG: 125.9 })).toBe(false);
    expect(counts(of('protein_days'), { proteinG: 200, proteinTargetG: null })).toBe(false);
    expect(counts(of('protein_days'), { proteinG: 0, proteinTargetG: 0 })).toBe(false);
  });

  it('meals: breakfast, lunch and dinner; a snack replaces none of them', () => {
    expect(counts(of('meals_days'), { slots: ['dinner', 'lunch', 'breakfast'] })).toBe(true);
    expect(counts(of('meals_days'), { slots: ['breakfast', 'lunch', 'snack'] })).toBe(false);
    expect(counts(of('lunch_days'), { slots: ['lunch'] })).toBe(true);
    expect(counts(of('lunch_days'), { slots: ['breakfast', 'dinner'] })).toBe(false);
  });

  it('fiber and water: the whole target; unknown is not enough', () => {
    expect(counts(of('fiber_days'), { fiberG: 28 })).toBe(true);
    expect(counts(of('fiber_days'), { fiberG: 27.9 })).toBe(false);
    expect(counts(of('fiber_days'), { fiberG: null })).toBe(false);
    expect(counts(of('fiber_days'), { fiberG: 40, fiberTargetG: null })).toBe(false);
    expect(counts(of('water_days'), { waterMl: 2500 })).toBe(true);
    expect(counts(of('water_days'), { waterMl: 2499 })).toBe(false);
    expect(counts(of('water_days'), { waterMl: 3000, waterTargetMl: null })).toBe(false);
  });

  it('a walk counts from 20 minutes', () => {
    expect(counts(of('walk_20'), { walkMin: 20 })).toBe(true);
    expect(counts(of('walk_20'), { walkMin: 19 })).toBe(false);
  });

  it('check-in: weight, sleep or feeling is enough', () => {
    expect(counts(of('checkin_days'), { weightKg: 70 })).toBe(true);
    expect(counts(of('checkin_days'), { sleepMin: 400 })).toBe(true);
    expect(counts(of('checkin_days'), { feeling: 1 })).toBe(true);
  });

  it('bedtime: in bed by the time, midnight comes after 23:15', () => {
    const task = of('bedtime', 23 * 60 + 15);
    expect(counts(task, { bedMin: 21 * 60 })).toBe(true);
    expect(counts(task, { bedMin: 23 * 60 + 15 })).toBe(true);
    expect(counts(task, { bedMin: 23 * 60 + 16 })).toBe(false);
    expect(counts(task, { bedMin: 10 })).toBe(false); // 00:10
    expect(counts(task, { sleepMin: 450 })).toBe(false); // hours known, bedtime not
  });

  it('a bedtime task without its time falls back to 23:15', () => {
    expect(counts(of('bedtime'), { bedMin: 23 * 60 + 15 })).toBe(true);
    expect(counts(of('bedtime'), { bedMin: 23 * 60 + 20 })).toBe(false);
  });
});

describe('weeklyTaskProgress: the week', () => {
  it('two workouts on one day are one training day', () => {
    const facts = WEEK.map((d, i) => emptyFact(d, { workouts: i === 1 ? 2 : i === 4 ? 1 : 0 }));
    for (const code of ['sessions', 'any_sessions'] as const) {
      const task = { code, target: 2 };
      expect(weeklyTaskProgress(task, facts)).toEqual({ task, done: 2, target: 2, dates: [WEEK[1], WEEK[4]], complete: true });
    }
  });

  it('says how far it is, and goes on counting after the target', () => {
    const task: WeeklyTask = { code: 'protein_days', target: 5 };
    const upTo = (n: number) => WEEK.map((d, i) => (i < n ? fullFact(d) : emptyFact(d)));
    expect(weeklyTaskProgress(task, upTo(4))).toMatchObject({ done: 4, complete: false });
    expect(weeklyTaskProgress(task, upTo(7))).toMatchObject({ done: 7, target: 5, complete: true });
    expect(weeklyTaskProgress(task, [])).toEqual({ task, done: 0, target: 5, dates: [], complete: false });
  });

  it('weekTally: more than asked in one task does not hide a gap in another', () => {
    const progress = [
      weeklyTaskProgress({ code: 'protein_days', target: 5 }, WEEK.map((d) => fullFact(d))),
      weeklyTaskProgress({ code: 'checkin_days', target: 5 }, WEEK.map((d, i) => emptyFact(d, i < 4 ? { weightKg: 70 } : {}))),
    ];
    expect(weekTally(progress)).toEqual({ done: 9, target: 10 });
    expect(weekTally([])).toEqual({ done: 0, target: 0 });
  });
});

describe('defaultWeeklyTasks', () => {
  const base = { plannedSessions: 4, hasProteinTarget: true };

  it('one for food, one for moving, one for the body', () => {
    expect(defaultWeeklyTasks(base)).toEqual([
      { code: 'protein_days', target: 5 },
      { code: 'sessions', target: 4 },
      { code: 'checkin_days', target: 5 },
    ]);
  });

  it('without a protein target: three meals; without a program: two workouts of any kind', () => {
    expect(defaultWeeklyTasks({ plannedSessions: 0, hasProteinTarget: false })).toEqual([
      { code: 'meals_days', target: 5 },
      { code: 'any_sessions', target: 2 },
      { code: 'checkin_days', target: 5 },
    ]);
  });

  it('walks for someone who puts the heart before strength and has no program', () => {
    const move = (focus: string[], plannedSessions = 0) => defaultWeeklyTasks({ ...base, plannedSessions, focus }).find((t) => WEEKLY_TASK_INFO[t.code].slot === 'move');
    expect(move(['nutrition', 'cardio'])).toEqual({ code: 'walk_20', target: 4 });
    expect(move(['cardio', 'strength'])).toEqual({ code: 'walk_20', target: 4 });
    expect(move(['strength', 'cardio'])).toEqual({ code: 'any_sessions', target: 2 });
    expect(move(['sleep'])).toEqual({ code: 'any_sessions', target: 2 });
    expect(move(['cardio'], 3)).toEqual({ code: 'sessions', target: 3 });
  });

  it('starts with what matters most to the user', () => {
    const order = (...focus: string[]) => codes(defaultWeeklyTasks({ ...base, focus }));
    expect(order('nutrition', 'sleep')).toEqual(['protein_days', 'sessions', 'checkin_days']);
    expect(order('strength', 'nutrition')).toEqual(['sessions', 'protein_days', 'checkin_days']);
    expect(order('cardio')).toEqual(['sessions', 'protein_days', 'checkin_days']);
    for (const f of ['sleep', 'mind', 'habits']) expect(order(f, 'strength')).toEqual(['checkin_days', 'protein_days', 'sessions']);
    expect(order()).toEqual(['protein_days', 'sessions', 'checkin_days']);
    // An option an admin added to the survey says nothing about the slots.
    expect(order('custom_1', 'sleep')).toEqual(['checkin_days', 'protein_days', 'sessions']);
  });
});

describe('taskAlternatives', () => {
  const input = { plannedSessions: 4, bedtimes: [] as number[] };

  it('the current one first, then the others of its slot, ready to store', () => {
    expect(taskAlternatives('meals_days', input)).toEqual([
      { code: 'meals_days', target: 5 },
      { code: 'protein_days', target: 5 },
      { code: 'fiber_days', target: 5 },
    ]);
    expect(taskAlternatives('any_sessions', input)).toEqual([
      { code: 'any_sessions', target: 3 },
      { code: 'sessions', target: 4 },
      { code: 'walk_20', target: 4 },
    ]);
    expect(taskAlternatives('checkin_days', { ...input, bedtimes: [1410, 1420, 1430] })).toEqual([
      { code: 'checkin_days', target: 5 },
      { code: 'bedtime', target: 5, atMin: 1405 },
      { code: 'water_days', target: 5 },
    ]);
  });

  it('a logged lunch is only for a thin week', () => {
    expect(codes(taskAlternatives('lunch_days', input))).toEqual(['lunch_days', 'protein_days', 'meals_days', 'fiber_days']);
    expect(codes(taskAlternatives('protein_days', input))).not.toContain('lunch_days');
  });

  it('no planned session: "train as planned" is not offered', () => {
    const free = { ...input, plannedSessions: 0 };
    expect(codes(taskAlternatives('walk_20', free))).toEqual(['walk_20', 'any_sessions']);
    expect(codes(taskAlternatives('sessions', free))).toEqual(['any_sessions', 'walk_20']);
  });

  it('everything offered can be stored', () => {
    for (const code of Object.keys(WEEKLY_TASK_INFO) as WeeklyTaskCode[]) {
      for (const task of taskAlternatives(code, input)) expect(parseWeeklyTasks([task])).toEqual([task]);
    }
  });
});

describe('resolveWeeklyTasks', () => {
  const stored: WeeklyTask[] = [{ code: 'protein_days', target: 4 }, { code: 'sessions', target: 4 }];

  it('sessions follow the calendar of the week', () => {
    expect(resolveWeeklyTasks(stored, 3)).toEqual([{ code: 'protein_days', target: 4 }, { code: 'sessions', target: 3 }]);
    expect(resolveWeeklyTasks(stored, 9)[1]).toEqual({ code: 'sessions', target: 7 });
  });

  it('without a planned session: any workouts, as many as before', () => {
    expect(resolveWeeklyTasks(stored, 0)).toEqual([{ code: 'protein_days', target: 4 }, { code: 'any_sessions', target: 4 }]);
    expect(resolveWeeklyTasks([{ code: 'sessions', target: 0 }], 0)).toEqual([{ code: 'any_sessions', target: 1 }]);
    expect(resolveWeeklyTasks([{ code: 'sessions', target: 12 }], 0)).toEqual([{ code: 'any_sessions', target: 7 }]);
  });

  it('never shows the same task twice', () => {
    const both: WeeklyTask[] = [{ code: 'sessions', target: 4 }, { code: 'any_sessions', target: 2 }];
    expect(resolveWeeklyTasks(both, 0)).toEqual([{ code: 'any_sessions', target: 2 }]);
    expect(resolveWeeklyTasks(both, 3)).toHaveLength(2);
  });
});

describe('bedtimeGoal', () => {
  it('a quarter of an hour before the usual bedtime, to 5 minutes', () => {
    expect(bedtimeGoal([23 * 60, 23 * 60 + 10, 23 * 60 + 20])).toBe(22 * 60 + 55);
    expect(bedtimeGoal([1383, 1383, 1383])).toBe(1365); // 23:03 → 22:48 → 22:45
    expect(bedtimeGoal([1380, 1390, 1400, 1420])).toBe(1380); // median 1395
  });

  it('00:10 is later than 23:50', () => {
    expect(bedtimeGoal([23 * 60 + 30, 23 * 60 + 40, 10])).toBe(23 * 60 + 25);
  });

  it('moves towards 23:30, half an hour at most in one go', () => {
    const at = (min: number) => bedtimeGoal([min, min, min]);
    expect(at(23 * 60 + 40)).toBe(23 * 60 + 25);
    expect(at(23 * 60 + 55)).toBe(23 * 60 + 30);
    expect(at(10)).toBe(23 * 60 + 40); // 0:10 → 23:40
    expect(at(60)).toBe(24 * 60 + 30); // 1:00 → 0:30
  });

  it('never asks for a time before 21:30', () => {
    expect(bedtimeGoal([20 * 60, 20 * 60, 20 * 60])).toBe(21 * 60 + 30);
  });

  it('23:15 until three nights are known', () => {
    expect(bedtimeGoal([])).toBe(1395);
    expect(bedtimeGoal([22 * 60, 22 * 60])).toBe(1395);
    expect(bedtimeGoal([22 * 60, 22 * 60, Number.NaN])).toBe(1395);
  });
});

describe('next week', () => {
  const three = defaultWeeklyTasks({ plannedSessions: 4, hasProteinTarget: true });

  it('lighter: one less of each, two less for the check-in, sessions become any workouts', () => {
    expect(lighterTasks(three, 4)).toEqual([
      { code: 'protein_days', target: 4 },
      { code: 'any_sessions', target: 3 },
      { code: 'checkin_days', target: 3 },
    ]);
    expect(lighterTasks([{ code: 'bedtime', target: 4, atMin: 1395 }], 4)).toEqual([{ code: 'bedtime', target: 3, atMin: 1395 }]);
  });

  it('lighter never goes below one, and starts from what the user sees', () => {
    expect(lighterTasks([{ code: 'walk_20', target: 1 }, { code: 'checkin_days', target: 2 }, { code: 'sessions', target: 1 }], 1).map((t) => t.target)).toEqual([1, 1, 1]);
    // No session planned next week: 4 was shown as "any 4 workouts", so 3.
    expect(lighterTasks([{ code: 'sessions', target: 4 }], 0)).toEqual([{ code: 'any_sessions', target: 3 }]);
    expect(codes(lighterTasks([{ code: 'sessions', target: 4 }, { code: 'any_sessions', target: 2 }], 4))).toEqual(['any_sessions']);
  });

  it('adds the task that fits the finding', () => {
    const add = (finding: Parameters<typeof addableTask>[0]['finding'], tasks: readonly WeeklyTask[] = three) => addableTask({ tasks, finding, bedtimes: [] });
    expect(add('sleep_kcal')).toEqual({ code: 'bedtime', target: 4, atMin: 1395 });
    expect(add('training_sleep')).toEqual({ code: 'bedtime', target: 4, atMin: 1395 });
    expect(add('weekend_kcal')).toEqual({ code: 'meals_days', target: 5 });
    expect(add('training_protein', [{ code: 'meals_days', target: 5 }])).toEqual({ code: 'protein_days', target: 5 });
  });

  it('else the first one not taken yet; never a fifth', () => {
    const add = (tasks: readonly WeeklyTask[], finding: Parameters<typeof addableTask>[0]['finding'] = null) => addableTask({ tasks, finding, bedtimes: [] });
    const taken = (...c: WeeklyTaskCode[]) => c.map((x) => of(x, 1395));
    expect(add(three, 'training_protein')).toMatchObject({ code: 'bedtime', target: 4 }); // protein is there already
    expect(add(three)).toMatchObject({ code: 'bedtime', target: 4 });
    expect(add(taken('protein_days', 'sessions', 'bedtime'), 'sleep_kcal')).toEqual({ code: 'water_days', target: 5 });
    expect(add(taken('bedtime', 'water_days'))).toEqual({ code: 'fiber_days', target: 5 });
    expect(add(taken('bedtime', 'water_days', 'fiber_days'))).toEqual({ code: 'walk_20', target: 3 });
    expect(add(taken('protein_days', 'sessions', 'checkin_days', 'bedtime'), 'weekend_kcal')).toBeNull();
    expect(MAX_WEEKLY_TASKS).toBe(4);
  });

  it('a thin week: one small thing, never more workouts than planned', () => {
    expect(thinWeekTasks(4)).toEqual([
      { code: 'lunch_days', target: 7 },
      { code: 'checkin_days', target: 3 },
      { code: 'any_sessions', target: 2 },
    ]);
    expect(thinWeekTasks(0)[2]).toEqual({ code: 'any_sessions', target: 2 });
    expect(thinWeekTasks(1)[2]).toEqual({ code: 'any_sessions', target: 1 });
  });

  it('a thin week looked back on late: lunch on the days that are left', () => {
    expect(thinWeekTasks(4, 6)[0]).toEqual({ code: 'lunch_days', target: 6 });
    expect(thinWeekTasks(4, 5).slice(1)).toEqual(thinWeekTasks(4).slice(1));
  });
});

describe('parseWeeklyTasks', () => {
  it('reads what was stored', () => {
    const tasks: WeeklyTask[] = [...defaultWeeklyTasks({ plannedSessions: 4, hasProteinTarget: true }), { code: 'bedtime', target: 4, atMin: 1380 }];
    expect(parseWeeklyTasks(JSON.parse(JSON.stringify(tasks)))).toEqual(tasks);
    expect(parseWeeklyTasks([{ code: 'walk_20', target: 7, note: 'x' }])).toEqual([{ code: 'walk_20', target: 7 }]);
  });

  it('refuses the whole list when one task cannot be used', () => {
    const ok = { code: 'walk_20', target: 4 };
    for (const bad of [
      null,
      undefined,
      'walk_20',
      { 0: ok },
      [],
      [ok, ok],
      [ok, null],
      [{ code: 'fly', target: 1 }],
      [{ code: 'toString', target: 1 }],
      [{ code: 'walk_20' }],
      [{ code: 'walk_20', target: 0 }],
      [{ code: 'walk_20', target: 8 }],
      [{ code: 'walk_20', target: 2.5 }],
      [{ code: 'walk_20', target: '4' }],
      ['protein_days', 'meals_days', 'fiber_days', 'walk_20', 'water_days'].map((code) => ({ code, target: 1 })),
    ]) {
      expect(parseWeeklyTasks(bad)).toBeNull();
    }
  });

  it('a bedtime without a usable time gets 23:15, and is read like any bedtime', () => {
    for (const atMin of [undefined, null, -1, 5000, 12.5, '1395']) expect(parseWeeklyTasks([{ code: 'bedtime', target: 4, atMin }])).toEqual([{ code: 'bedtime', target: 4, atMin: 1395 }]);
    expect(parseWeeklyTasks([{ code: 'bedtime', target: 4, atMin: 15 }])).toEqual([{ code: 'bedtime', target: 4, atMin: 1455 }]); // 00:15
  });
});
