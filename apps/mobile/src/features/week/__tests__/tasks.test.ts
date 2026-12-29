import { coach } from '@aurafit/core';

import { swapTask, taskOptions } from '../tasks';

const protein: coach.WeeklyTask = { code: 'protein_days', target: 5 };
const sessions: coach.WeeklyTask = { code: 'sessions', target: 4 };
const checkin: coach.WeeklyTask = { code: 'checkin_days', target: 5 };
const meals: coach.WeeklyTask = { code: 'meals_days', target: 5 };

describe('taskOptions', () => {
  const input = { plannedSessions: 4, bedtimes: [] };

  it('starts with the task itself', () => {
    const options = taskOptions([protein, sessions, checkin], 0, input);
    expect(options[0]?.code).toBe('protein_days');
    expect(options.length).toBeGreaterThan(1);
  });

  it('leaves out what another task already is', () => {
    const options = taskOptions([protein, sessions, checkin, meals], 0, input);
    expect(options.map((o) => o.code)).not.toContain('meals_days');
  });

  it('gives a list that can be stored, whatever is picked', () => {
    const tasks = [protein, sessions, checkin, meals];
    tasks.forEach((_, index) => {
      for (const next of taskOptions(tasks, index, input)) {
        expect(coach.parseWeeklyTasks(swapTask(tasks, tasks, index, next))).not.toBeNull();
      }
    });
  });

  it('is empty for a task that is gone', () => {
    expect(taskOptions([protein], 3, input)).toEqual([]);
  });
});

describe('swapTask', () => {
  it('replaces one task and leaves the others as stored', () => {
    const tasks = coach.resolveWeeklyTasks([protein, { code: 'sessions', target: 9 }, checkin], 4);
    expect(swapTask([protein, sessions, checkin], tasks, 0, meals)).toEqual([meals, sessions, checkin]);
  });

  it('keeps "as planned" when this week has no sessions', () => {
    const stored = [protein, sessions, checkin];
    const tasks = coach.resolveWeeklyTasks(stored, 0);
    expect(tasks[1]?.code).toBe('any_sessions');
    expect(swapTask(stored, tasks, 0, meals)[1]).toEqual(sessions);
  });
});
