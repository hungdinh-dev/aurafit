import type { coach } from '@aurafit/core';

import { hiddenFindings, tasksOfChoice, withoutSkipped } from '../meeting';

const met = (week_start: string, finding: string | null, finding_answer: string | null) => ({ week_start, finding, finding_answer });

describe('hiddenFindings', () => {
  it('leaves out what was rejected, for good, and what was shown in the last four weeks', () => {
    const meetings = [
      met('2026-12-21', 'sleep_kcal', 'yes'),
      met('2026-11-30', 'weekend_kcal', null),
      met('2026-11-23', 'protein_kcal', 'yes'),
      met('2026-09-07', 'sleep_load', 'no'),
      met('2026-12-14', null, null),
    ];
    expect(hiddenFindings(meetings, '2026-12-28').sort()).toEqual(['sleep_kcal', 'sleep_load', 'weekend_kcal']);
  });

  it('does not count the meeting of the same week', () => {
    expect(hiddenFindings([met('2026-12-28', 'sleep_kcal', 'no')], '2026-12-28')).toEqual([]);
  });
});

it('withoutSkipped drops the food of a day left out, and only the food', () => {
  const fact = (date: string) => ({ date, kcal: 700, proteinG: 40, fiberG: 5, slots: ['lunch'], sleepMin: 400 }) as unknown as coach.WeekFact;
  const [a, b] = withoutSkipped([fact('2026-12-28'), fact('2026-12-29')], { '2026-12-28': 'skip', '2026-12-29': 'complete' });
  expect(a).toMatchObject({ kcal: null, proteinG: 0, fiberG: null, slots: [], sleepMin: 400 });
  expect(b).toMatchObject({ kcal: 700, slots: ['lunch'] });
});

describe('tasksOfChoice', () => {
  const tasks: coach.WeeklyTask[] = [
    { code: 'protein_days', target: 5 },
    { code: 'sessions', target: 4 },
    { code: 'checkin_days', target: 5 },
  ];
  const input = { tasks, added: null, thin: null, plannedNext: 4 };

  it('keeps the tasks, or adds one', () => {
    expect(tasksOfChoice({ ...input, choice: 'keep' })).toEqual(tasks);
    const walk: coach.WeeklyTask = { code: 'walk_20', target: 4 };
    expect(tasksOfChoice({ ...input, choice: 'add', added: walk })).toEqual([...tasks, walk]);
    expect(tasksOfChoice({ ...input, choice: 'add' })).toEqual(tasks);
  });

  it('makes the week lighter', () => {
    const lighter = tasksOfChoice({ ...input, choice: 'lighter' });
    expect(lighter.length).toBeLessThanOrEqual(tasks.length);
    expect(lighter).not.toEqual(tasks);
  });

  it('asks for one thing after a thin week', () => {
    const one: coach.WeeklyTask = { code: 'lunch_days', target: 7 };
    expect(tasksOfChoice({ ...input, choice: 'thin', thin: one })).toEqual([one]);
  });
});
