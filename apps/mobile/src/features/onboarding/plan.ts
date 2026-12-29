import { time } from '@aurafit/core';

import { NO_TRAINING } from './draft';

/**
 * The 12-week plan page (OnbPlan.dc.html, board 89): dates and the three week-1 tasks derived
 * from the obstacle (Q3) and the training days (Q8). Texts live in i18n (`onboarding:plan.tasks.<id>`).
 */

export const PLAN_WEEKS = 12;

export function planRange(today: string): { start: string; end: string } {
  return { start: today, end: time.addDays(today, PLAN_WEEKS * 7) };
}

/** Obstacle option keys with their own week-1 copy (others use `motivation`). */
export const OBSTACLES = ['time', 'motivation', 'start', 'emotional', 'schedule'] as const;
export type Obstacle = (typeof OBSTACLES)[number];

export function obstacleOf(key: string | null): Obstacle {
  return (OBSTACLES as readonly string[]).includes(key ?? '') ? (key as Obstacle) : 'motivation';
}

export type TaskId =
  | 'logDinner'
  | 'workoutLight'
  | 'workoutHome'
  | 'workoutGuided'
  | 'workoutAnyDays'
  | 'walk'
  | 'logMeals'
  | 'logMealsBusy'
  | 'protein'
  | 'freeDay'
  | 'craving';

/**
 * How often a task repeats:
 * `today` (one day), `sessions` (`count` workouts on `days`, or any days when `days` is empty),
 * `daily`, `fiveOfSeven`, `days` (on `days`), `whenNeeded`.
 */
export type TaskFreq = 'today' | 'sessions' | 'daily' | 'fiveOfSeven' | 'days' | 'whenNeeded';

export type WeekOneTask = { id: TaskId; freq: TaskFreq; days: number[]; count: number | null };

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
/** Home workouts suggested when the user does not train yet ("2 buổi tập tại chỗ 20 phút"). */
const STARTER_SESSIONS = 2;

/**
 * Week-1 tasks (3 small ones). Training days come from Q8; without training days the workout task
 * is "N sessions, pick the days". Weekdays are ISO (1 = Monday).
 */
export function weekOneTasks(input: {
  obstacle: string | null;
  trainingKinds: readonly string[];
  trainingDays: readonly number[];
  freeDaysPerWeek: number;
  today: string;
}): WeekOneTask[] {
  const obstacle = obstacleOf(input.obstacle);
  const todayDay = time.isoWeekday(input.today);
  const trains = input.trainingKinds.length > 0 && !input.trainingKinds.includes(NO_TRAINING);
  const days = trains ? [...input.trainingDays].sort((a, b) => a - b) : [];
  const sessions = (id: TaskId): WeekOneTask =>
    days.length > 0
      ? { id, freq: 'sessions', days, count: days.length }
      : { id: 'workoutHome', freq: 'sessions', days: [], count: STARTER_SESSIONS };
  const dinner: WeekOneTask = { id: 'logDinner', freq: 'today', days: [todayDay], count: null };

  switch (obstacle) {
    case 'time':
      return [dinner, sessions('workoutHome'), { id: 'walk', freq: 'daily', days: ALL_DAYS, count: null }];
    case 'start': {
      // Protein on rest days when there are any, otherwise three spread-out days.
      const rest = ALL_DAYS.filter((d) => !days.includes(d)).slice(0, 3);
      const proteinDays = rest.length >= 3 ? rest : [2, 4, 6];
      return [dinner, sessions('workoutGuided'), { id: 'protein', freq: 'days', days: proteinDays, count: proteinDays.length }];
    }
    case 'emotional':
      return [
        dinner,
        input.freeDaysPerWeek > 0
          ? { id: 'freeDay', freq: 'days', days: [6], count: 1 }
          : { id: 'logMeals', freq: 'fiveOfSeven', days: ALL_DAYS, count: 5 },
        { id: 'craving', freq: 'whenNeeded', days: ALL_DAYS, count: null },
      ];
    case 'schedule':
      return [
        dinner,
        { id: 'workoutAnyDays', freq: 'sessions', days: [], count: days.length > 0 ? days.length : STARTER_SESSIONS },
        { id: 'logMealsBusy', freq: 'fiveOfSeven', days: ALL_DAYS, count: 5 },
      ];
    case 'motivation':
      return [dinner, sessions('workoutLight'), { id: 'logMeals', freq: 'fiveOfSeven', days: ALL_DAYS, count: 5 }];
  }
}
