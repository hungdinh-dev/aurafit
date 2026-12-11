import { time } from '@aurafit/core';

import { planRange, weekOneTasks } from '../plan';
import { TODAY } from './survey.fixtures';

const base = { obstacle: 'time', trainingKinds: ['gym'], trainingDays: [5, 1, 3], freeDaysPerWeek: 1, today: TODAY };
const ids = (tasks: { id: string }[]) => tasks.map((t) => t.id);

describe('planRange', () => {
  it('covers 12 weeks from today', () => {
    expect(planRange(TODAY)).toEqual({ start: TODAY, end: '2027-03-05' });
  });
});

describe('weekOneTasks', () => {
  it('starts with a photo today, then training on the chosen days', () => {
    const tasks = weekOneTasks(base);
    expect(tasks).toHaveLength(3);
    expect(tasks[0]).toEqual({ id: 'photoDinner', freq: 'today', days: [time.isoWeekday(TODAY)], count: null });
    expect(tasks[1]).toEqual({ id: 'workoutHome', freq: 'sessions', days: [1, 3, 5], count: 3 });
    expect(tasks[2]!.id).toBe('walk');
  });

  it('without training: two home sessions, any days', () => {
    expect(weekOneTasks({ ...base, trainingKinds: ['none'] })[1]).toEqual({ id: 'workoutHome', freq: 'sessions', days: [], count: 2 });
    expect(weekOneTasks({ ...base, trainingKinds: [] })[1]!.count).toBe(2);
  });

  it('follows the obstacle', () => {
    expect(ids(weekOneTasks({ ...base, obstacle: 'motivation' }))).toEqual(['photoDinner', 'workoutLight', 'logMeals']);
    expect(ids(weekOneTasks({ ...base, obstacle: 'start' }))).toEqual(['photoDinner', 'workoutGuided', 'protein']);
    expect(ids(weekOneTasks({ ...base, obstacle: 'schedule' }))).toEqual(['photoDinner', 'workoutAnyDays', 'logMealsBusy']);
    expect(ids(weekOneTasks({ ...base, obstacle: 'emotional' }))).toEqual(['photoDinner', 'freeDay', 'craving']);
    expect(ids(weekOneTasks({ ...base, obstacle: 'emotional', freeDaysPerWeek: 0 }))).toEqual(['photoDinner', 'logMeals', 'craving']);
    // Admin-added obstacle options use the motivation tasks.
    expect(ids(weekOneTasks({ ...base, obstacle: 'kids' }))).toEqual(ids(weekOneTasks({ ...base, obstacle: 'motivation' })));
  });

  it('protein goes on rest days, or spread out when there are too few', () => {
    expect(weekOneTasks({ ...base, obstacle: 'start' })[2]!.days).toEqual([2, 4, 6]);
    expect(weekOneTasks({ ...base, obstacle: 'start', trainingDays: [2, 4] })[2]!.days).toEqual([1, 3, 5]);
    expect(weekOneTasks({ ...base, obstacle: 'start', trainingDays: [1, 2, 3, 4, 5] })[2]!.days).toEqual([2, 4, 6]);
  });

  it('busy schedule: the same number of sessions on any days', () => {
    expect(weekOneTasks({ ...base, obstacle: 'schedule' })[1]).toEqual({ id: 'workoutAnyDays', freq: 'sessions', days: [], count: 3 });
  });
});
