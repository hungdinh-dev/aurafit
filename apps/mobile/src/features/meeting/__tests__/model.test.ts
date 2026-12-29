import type { coach } from '@aurafit/core';

import {
  addedTask,
  answeredNo,
  askedDays,
  calorieState,
  daysForOneAnswer,
  daysLeft,
  isOffered,
  isThinWeek,
  markOf,
  meetingFacts,
  meetingPage,
  meetingView,
  nextWeekChoices,
  stillOpen,
  thinTasks,
  weekColumns,
} from '../model';

/** Monday 28/12/2026 to Sunday 3/1/2027. */
const MONDAY = '2026-12-28';
const SUNDAY = '2027-01-03';
const LAST_MONDAY = '2026-12-21';

type Days = [coach.WeekDayState, number | null][];
const week = (days: Days): coach.WeekDay[] =>
  days.map(([state, kcal], i) => ({ date: i < 4 ? `2026-12-${28 + i}` : `2027-01-0${i - 3}`, state, kcal }));
const full = (n: number): Days => Array.from({ length: n }, () => ['logged', 1850]);

describe('meetingView', () => {
  const base = { isLoading: false, failed: false, today: '2027-01-01', planStart: '2026-12-07', week: null, doneWeeks: [] };

  it('holds the meeting of this visit, also after it was saved', () => {
    expect(meetingView({ ...base, week: MONDAY })).toEqual({ kind: 'meeting', weekStart: MONDAY });
    expect(meetingView({ ...base, week: MONDAY, doneWeeks: [MONDAY], isLoading: true })).toEqual({ kind: 'meeting', weekStart: MONDAY });
  });

  it('knows loading, a failure and a missing plan apart', () => {
    expect(meetingView({ ...base, isLoading: true, planStart: null }).kind).toBe('loading');
    expect(meetingView({ ...base, failed: true, planStart: null }).kind).toBe('error');
    expect(meetingView({ ...base, planStart: null }).kind).toBe('noPlan');
  });

  it('shows what was agreed until the next meeting is near', () => {
    // Friday, last week's meeting was held.
    expect(meetingView({ ...base, doneWeeks: [LAST_MONDAY] })).toEqual({ kind: 'done', weekStart: LAST_MONDAY });
    // Sunday evening, this week's is done too.
    expect(meetingView({ ...base, today: SUNDAY, doneWeeks: [MONDAY, LAST_MONDAY] })).toEqual({ kind: 'done', weekStart: MONDAY });
  });

  it('says when the next one opens', () => {
    expect(meetingView(base)).toEqual({ kind: 'closed', date: SUNDAY });
    // Sunday before 17:00: today's meeting matters more than last week's summary.
    expect(meetingView({ ...base, today: SUNDAY, doneWeeks: [LAST_MONDAY] })).toEqual({ kind: 'closed', date: SUNDAY });
    // Started on a Friday: the first meeting is a week later.
    expect(meetingView({ ...base, planStart: '2027-01-01' })).toEqual({ kind: 'closed', date: '2027-01-10' });
  });

  it('leaves out a meeting from before the plan was started again', () => {
    expect(meetingView({ ...base, planStart: '2026-12-29', doneWeeks: [LAST_MONDAY] })).toEqual({ kind: 'closed', date: SUNDAY });
  });
});

describe('thin week', () => {
  it('has fewer than four days of food, however often somebody stepped on the scale', () => {
    expect(isThinWeek(week([...full(3), ['empty', null], ['empty', null], ['empty', null], ['today', null]]))).toBe(true);
    expect(isThinWeek(week([...full(4), ['empty', null], ['empty', null], ['today', null]]))).toBe(false);
    expect(isThinWeek([])).toBe(true);
  });

  it('still asks when an answer can save the week, and does not jump while answering', () => {
    const low = week([...full(3), ['low', 620], ['empty', null], ['empty', null], ['today', null]]);
    expect(isThinWeek(low)).toBe(false);
    expect(isThinWeek(low.map((d) => (d.state === 'low' ? { ...d, state: 'skipped' } : d)))).toBe(false);
    // Left out without any food: nothing can come of it.
    expect(isThinWeek(week([...full(3), ['skipped', null], ['empty', null], ['empty', null], ['today', null]]))).toBe(true);
  });

  it('picks the page of each step', () => {
    const days = week([...full(4), ['empty', null], ['empty', null], ['today', null]]);
    expect(([1, 2, 3, 4] as const).map((s) => meetingPage(s, { enough: true, days }))).toEqual(['days', 'compare', 'finding', 'next']);
    // The answers left too little.
    expect(meetingPage(2, { enough: false, days })).toBe('thin');
    expect(meetingPage(1, { enough: false, days: week(full(2)) })).toBe('thin');
  });
});

describe('the small tasks after a thin week', () => {
  /** The week looked back on is 21–27/12, the new one starts on Monday 28/12. */
  const lunch = (today: string) => thinTasks(5, '2026-12-28', today)[0];

  it.each([
    ['Sunday', '2026-12-27', 7],
    ['Monday', '2026-12-28', 7],
    ['Tuesday', '2026-12-29', 6],
    ['Wednesday', '2026-12-30', 5],
  ])('held on %s: "every day" is every day still ahead', (_, today, target) => {
    expect(lunch(today)).toEqual({ code: 'lunch_days', target });
  });

  it('the other two stay as they are', () => {
    expect(thinTasks(5, '2026-12-28', '2026-12-30').slice(1)).toEqual(thinTasks(5, '2026-12-28', '2026-12-27').slice(1));
  });
});

describe('days of step 1', () => {
  const days = week([...full(3), ['low', 620], ['empty', null], ['skipped', 300], ['confirmed', 900]]);

  it('asks about unfinished days, oldest first, and keeps the answered ones', () => {
    expect(askedDays(days).map((d) => d.date)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(daysLeft(days)).toBe(2);
    expect(days.map(markOf)).toEqual([null, null, null, null, null, 'skip', 'complete']);
  });

  it('never asks about today or a full day', () => {
    expect(askedDays(week([...full(6), ['today', 300]]))).toEqual([]);
  });

  it('always has seven columns', () => {
    // Started on Thursday.
    const columns = weekColumns(MONDAY, days.slice(3));
    expect(columns.map((c) => c.day?.state ?? null)).toEqual([null, null, null, 'low', 'empty', 'skipped', 'confirmed']);
    expect(columns[6]!.date).toBe(SUNDAY);
  });
});

describe('one answer for many days', () => {
  it('is offered from three open days on, for exactly those days', () => {
    const two = week([...full(4), ['low', 500], ['empty', null], ['today', null]]);
    expect(daysForOneAnswer(two)).toEqual([]);
    const many = week([...full(1), ['low', 500], ['low', 640], ['skipped', null], ['empty', null], ['confirmed', 900], ['today', null]]);
    expect(daysForOneAnswer(many)).toEqual([many[1]!.date, many[2]!.date, many[4]!.date]);
  });
});

describe('nextWeekChoices', () => {
  const tasks: coach.WeeklyTask[] = [
    { code: 'protein_days', target: 5 },
    { code: 'sessions', target: 4 },
    { code: 'checkin_days', target: 5 },
  ];
  const base = { stored: tasks, current: tasks, plannedNext: 4, tally: { done: 13, target: 14 }, finding: null, bedtimes: [1410, 1410, 1420] };

  it('suggests keeping the week when nothing speaks for a change', () => {
    const c = nextWeekChoices(base);
    expect(c.suggested).toBe('keep');
    expect(c.keep).toEqual({ tasks: 3, sameTargets: true });
    expect(c.add).toMatchObject({ task: { code: 'bedtime', target: 4 }, fromFinding: false });
    // The check-in goes down by two, the others by one.
    expect(c.lighter).toEqual({ least: 1, most: 2, tasks: 3 });
  });

  it('suggests the task a pattern asks for, unless the user said no to it', () => {
    expect(nextWeekChoices({ ...base, finding: 'sleep_kcal' })).toMatchObject({ suggested: 'add', add: { fromFinding: true, task: { code: 'bedtime' } } });
    // Protein days are a task already: what is offered instead has nothing to do with the pattern.
    expect(nextWeekChoices({ ...base, finding: 'training_protein' })).toMatchObject({ suggested: 'keep', add: { fromFinding: false } });
  });

  it('suggests less when under half was done, whatever the pattern', () => {
    expect(nextWeekChoices({ ...base, tally: { done: 6, target: 14 }, finding: 'sleep_kcal' }).suggested).toBe('lighter');
    expect(nextWeekChoices({ ...base, tally: { done: 7, target: 14 } }).suggested).toBe('keep');
  });

  it('says when the training calendar changes the amounts', () => {
    expect(nextWeekChoices({ ...base, plannedNext: 3 }).keep).toEqual({ tasks: 3, sameTargets: false });
  });

  it('offers only what is possible', () => {
    const four: coach.WeeklyTask[] = [...tasks, { code: 'bedtime', target: 4, atMin: 1395 }];
    const c = nextWeekChoices({ ...base, stored: four, current: four });
    expect(c.add).toBeNull();
    expect(isOffered(c, 'add')).toBe(false);
    expect(isOffered(c, 'keep')).toBe(true);
    expect(isOffered(c, null)).toBe(false);
    const least: coach.WeeklyTask[] = [{ code: 'walk_20', target: 1 }];
    expect(nextWeekChoices({ ...base, stored: least, current: least, tally: { done: 0, target: 1 } })).toMatchObject({ lighter: null, suggested: 'keep' });
    // Only some of them can go down.
    const mixed: coach.WeeklyTask[] = [{ code: 'walk_20', target: 1 }, { code: 'protein_days', target: 5 }];
    expect(nextWeekChoices({ ...base, stored: mixed, current: mixed }).lighter).toEqual({ least: 0, most: 1, tasks: 1 });
  });
});

describe('calorieState', () => {
  const none = { waiting: false, gaveUp: false, hasAnswer: false, hasOffer: false };

  it('waits, then shows what there is', () => {
    expect(calorieState({ ...none, waiting: true, hasOffer: true })).toBe('waiting');
    expect(calorieState({ ...none, hasOffer: true })).toBe('offer');
    expect(calorieState({ ...none, hasOffer: true, hasAnswer: true })).toBe('answered');
    expect(calorieState(none)).toBe('none');
  });

  it('lets nothing push its way in after the wait', () => {
    expect(calorieState({ ...none, waiting: true, gaveUp: true })).toBe('none');
    expect(calorieState({ ...none, gaveUp: true, hasOffer: true })).toBe('none');
  });
});

describe('what step 4 still needs', () => {
  it('is a choice first, then an answer about the calories', () => {
    expect(stillOpen(null, 'offer')).toBe('choice');
    expect(stillOpen('keep', 'offer')).toBe('calories');
    expect(stillOpen('keep', 'answered')).toBeNull();
    // Nobody waits for the server's review, and most weeks have no proposal.
    expect(stillOpen('add', 'waiting')).toBeNull();
    expect(stillOpen('lighter', 'none')).toBeNull();
  });

  it('forgets a pattern only when the user says no', () => {
    expect([answeredNo('no'), answeredNo('yes'), answeredNo(null)]).toEqual([true, false, false]);
  });
});

describe('facts saved with the meeting', () => {
  const rows: coach.CompareRow[] = [
    { code: 'lift', now: 50, before: 47.5, first: 45, tone: 'better', lift: { slug: 'lat-pulldown', metric: 'load' } },
    { code: 'weight', now: 68.3, before: 68.8, first: 70, tone: 'better' },
    { code: 'protein_days', now: 4, before: 3, first: 1, tone: 'better' },
    { code: 'sleep', now: 425, before: 405, first: 380, tone: 'better' },
    { code: 'workouts', now: 4, before: 3, first: 2, tone: 'better' },
  ];

  it('stay far under the 4 KB of the column', () => {
    const facts = meetingFacts({ tally: { done: 13, target: 14 }, loggedDays: 6, weighIns: 4, nights: 5, rows }, 'bedtime');
    expect(JSON.stringify(facts).length).toBeLessThan(1000);
    expect(addedTask(JSON.parse(JSON.stringify(facts)))).toBe('bedtime');
  });

  it('read back safely', () => {
    for (const facts of [null, 'x', {}, { added: null }, { added: 'nonsense' }, { added: 7 }]) expect(addedTask(facts)).toBeNull();
  });
});
