/**
 * Why each task of the week is there, where it is done and what it can become (board P6 "Tuần này").
 * Pure – tested in `__tests__/weekText.test.ts`.
 */
import { coach, health } from '@aurafit/core';

import { taskOptions } from '@/features/week/tasks';

/** Keys under `plan:tab.week.why`. */
export type TaskReason =
  | { key: 'changed' | 'focusFood' | 'focusSleep' | 'focusCardio' }
  | { key: 'protein' | 'meals' | 'fiber' | 'lunch' }
  | { key: 'sessionsPlain' | 'anySessions' | 'walk' }
  | { key: 'sessions'; names: string }
  | { key: 'checkinNeed' | 'checkinEnough' | 'checkinKeep' | 'bedtimeStep' | 'bedtime' | 'water' };

export interface ReasonContext {
  /** Changed since this screen was opened. */
  changed: boolean;
  /** Survey answers, the most important first. */
  focus: readonly string[];
  /** Planned sessions of the week, as named on the calendar. */
  sessionNames: readonly string[];
  /** Last two weeks (`windowCounts`). */
  weighIns: number;
  loggedDays: number;
  /** Nights with a known bedtime behind the bedtime task. */
  nights: number;
}

/** With fewer nights the bedtime is a general one, not "a bit earlier than usual" (as `coach.bedtimeGoal`). */
const NIGHTS_FOR_USUAL = 3;

export function taskReason(code: coach.WeeklyTaskCode, ctx: ReasonContext): TaskReason {
  if (ctx.changed) return { key: 'changed' };
  if (coach.WEEKLY_TASK_INFO[code].slot === 'food' && ctx.focus[0] === 'nutrition') return { key: 'focusFood' };
  switch (code) {
    case 'protein_days':
      return { key: 'protein' };
    case 'meals_days':
      return { key: 'meals' };
    case 'fiber_days':
      return { key: 'fiber' };
    case 'lunch_days':
      return { key: 'lunch' };
    case 'sessions': {
      const names = [...new Set(ctx.sessionNames)].join(', ');
      return names ? { key: 'sessions', names } : { key: 'sessionsPlain' };
    }
    case 'any_sessions':
      return { key: 'anySessions' };
    case 'walk_20':
      return { key: ctx.focus[0] === 'cardio' ? 'focusCardio' : 'walk' };
    case 'checkin_days':
      if (ctx.weighIns < health.MIN_WEIGH_INS) return { key: 'checkinNeed' };
      return { key: ctx.loggedDays >= health.MIN_LOGGED_DAYS ? 'checkinEnough' : 'checkinKeep' };
    case 'bedtime':
      if (ctx.focus[0] === 'sleep') return { key: 'focusSleep' };
      return { key: ctx.nights >= NIGHTS_FOR_USUAL ? 'bedtimeStep' : 'bedtime' };
    case 'water_days':
      return { key: 'water' };
  }
}

/** Where a task is done; `checkin` opens the morning sheet. */
export type TaskPlace = '/food/add' | '/train' | '/health/cardio-log' | '/health/log' | '/today' | 'checkin';

const PLACES: Readonly<Record<coach.WeeklyTaskCode, TaskPlace>> = {
  protein_days: '/food/add',
  meals_days: '/food/add',
  fiber_days: '/food/add',
  lunch_days: '/food/add',
  sessions: '/train',
  any_sessions: '/train',
  walk_20: '/health/cardio-log',
  checkin_days: 'checkin',
  bedtime: '/health/log',
  // The only screen with the water buttons.
  water_days: '/today',
};
export const taskPlace = (code: coach.WeeklyTaskCode): TaskPlace => PLACES[code];

/**
 * The choices for the task at `index`, in an order that stays while the user tries them out. `first`:
 * the task that was there when the screen opened. It is offered as it was (with a lighter target, or the
 * lunch task core does not offer again), so a change can always be taken back.
 */
export function swapOptions(
  tasks: readonly coach.WeeklyTask[],
  index: number,
  first: coach.WeeklyTask,
  input: { plannedSessions: number; bedtimes: readonly number[] },
): coach.WeeklyTask[] {
  const before = tasks.map((task, i) => (i === index ? first : task));
  const options = taskOptions(before, index, input).map((o) => (o.code === first.code ? first : o));
  // Another kind of task is here by now (chosen in the weekly meeting): `first` is no way back for it.
  return options.some((o) => o.code === tasks[index]?.code) ? options : taskOptions(tasks, index, input);
}

/** Survey answers with a line under the tasks; anything an admin adds later has none. */
const OBSTACLES = ['time', 'motivation', 'start', 'emotional', 'schedule'] as const;
export type Obstacle = (typeof OBSTACLES)[number];
export const knownObstacle = (value: string | null): Obstacle | null => OBSTACLES.find((o) => o === value) ?? null;

const FOCUSES = ['nutrition', 'strength', 'cardio', 'sleep', 'mind', 'habits'] as const;
export type Focus = (typeof FOCUSES)[number];
export const knownFocus = (value: string | undefined): Focus | null => FOCUSES.find((o) => o === value) ?? null;
