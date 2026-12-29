/**
 * PRG-07, TSK-01 – the weekly tasks: usually three, one for food, one for moving and one for the
 * body. A task is a number of days in the week and is counted from what was logged anyway, never
 * ticked by hand. At the weekly meeting (HLT-07) the user keeps them, adds one or makes them lighter.
 *
 * `plannedSessions` is always the number of days with a planned session: a second session on the same
 * day does not count twice, so counting it would make the target impossible.
 *
 * Which tasks there are and every number of days are our own rule, except: enough protein is the rule
 * of the daily score, the fiber target is 14 g per 1,000 kcal (IOM DRI 2005, `nutrition.fiberTargetG`).
 */
import { median } from '../health/median';
import type { LocalDate } from '../time';
import { BEDTIME_LIMIT_MIN, normalizeBedtime } from './dailyScore';
import { checkedIn, proteinDone, type MealSlotCode, type WeekFact } from './weekFacts';
import type { WeekFindingCode } from './weekReview';

export type WeeklyTaskCode =
  | 'protein_days'
  | 'meals_days'
  | 'fiber_days'
  | 'lunch_days'
  | 'sessions'
  | 'any_sessions'
  | 'walk_20'
  | 'checkin_days'
  | 'bedtime'
  | 'water_days';
export type WeeklyTaskSlot = 'food' | 'move' | 'body';
export type WeeklyTaskUnit = 'day' | 'session' | 'time' | 'night';

/** As stored in `weekly_plans.tasks`. */
export interface WeeklyTask {
  code: WeeklyTaskCode;
  target: number;
  /** `bedtime` only, normalized minutes (23:15 = 1395). */
  atMin?: number;
}

/** Usual target; at most one a day. The real target of `sessions` is the plan of the week. */
export const WEEKLY_TASK_INFO: Readonly<Record<WeeklyTaskCode, { slot: WeeklyTaskSlot; unit: WeeklyTaskUnit; target: number; max: number }>> = {
  protein_days: { slot: 'food', unit: 'day', target: 5, max: 7 },
  meals_days: { slot: 'food', unit: 'day', target: 5, max: 7 },
  fiber_days: { slot: 'food', unit: 'day', target: 5, max: 7 },
  /** Thin week only. */
  lunch_days: { slot: 'food', unit: 'day', target: 7, max: 7 },
  sessions: { slot: 'move', unit: 'session', target: 3, max: 7 },
  any_sessions: { slot: 'move', unit: 'session', target: 3, max: 7 },
  walk_20: { slot: 'move', unit: 'time', target: 4, max: 7 },
  checkin_days: { slot: 'body', unit: 'day', target: 5, max: 7 },
  bedtime: { slot: 'body', unit: 'night', target: 5, max: 7 },
  water_days: { slot: 'body', unit: 'day', target: 5, max: 7 },
};
const CODES = Object.keys(WEEKLY_TASK_INFO) as WeeklyTaskCode[];
export const MAX_WEEKLY_TASKS = 4;

const WALK_MIN = 20;
const MAIN_MEALS: readonly MealSlotCode[] = ['breakfast', 'lunch', 'dinner'];
/** Bedtime to aim for while the usual one is unknown (23:15), and the earliest one ever asked for. */
const DEFAULT_BEDTIME_MIN = 23 * 60 + 15;
const EARLIEST_BEDTIME_MIN = 21 * 60 + 30;
/** Earlier than usual by: at least, and at most in one go. */
const BEDTIME_STEP = { least: 15, most: 30 } as const;
const MIN_NIGHTS_FOR_BEDTIME = 3;

const inRange = (target: number, code: WeeklyTaskCode): number => Math.min(WEEKLY_TASK_INFO[code].max, Math.max(1, Math.round(target)));

// What counts ---------------------------------------------------------------------------------

const reached = (value: number, target: number | null): boolean => target !== null && target > 0 && value >= target;
const trained = (f: WeekFact): boolean => f.workouts > 0;

const COUNTS: Readonly<Record<WeeklyTaskCode, (f: WeekFact, task: WeeklyTask) => boolean>> = {
  protein_days: proteinDone,
  meals_days: (f) => MAIN_MEALS.every((s) => f.slots.includes(s)),
  fiber_days: (f) => f.fiberG !== null && reached(f.fiberG, f.fiberTargetG),
  lunch_days: (f) => f.slots.includes('lunch'),
  sessions: trained,
  any_sessions: trained,
  walk_20: (f) => f.walkMin >= WALK_MIN,
  checkin_days: checkedIn,
  // The night that ended on Monday morning belongs to the week: it began on Sunday, after the meeting.
  bedtime: (f, task) => f.bedMin !== null && normalizeBedtime(f.bedMin) <= (task.atMin ?? DEFAULT_BEDTIME_MIN),
  water_days: (f) => reached(f.waterMl, f.waterTargetMl),
};

export interface WeeklyTaskProgress {
  task: WeeklyTask;
  /** May go past the target. */
  done: number;
  target: number;
  /** Days that count. */
  dates: LocalDate[];
  complete: boolean;
}

/** `facts`: the days of one week (a missing day = nothing logged). Pass resolved tasks. */
export function weeklyTaskProgress(task: WeeklyTask, facts: readonly WeekFact[]): WeeklyTaskProgress {
  const dates = facts.filter((f) => COUNTS[task.code](f, task)).map((f) => f.date);
  return { task, done: dates.length, target: task.target, dates, complete: dates.length >= task.target };
}

/** "13 of 14": doing more of one task does not hide a gap in another. */
export function weekTally(progress: readonly WeeklyTaskProgress[]): { done: number; target: number } {
  return progress.reduce((sum, p) => ({ done: sum.done + Math.min(p.done, p.target), target: sum.target + p.target }), { done: 0, target: 0 });
}

// Choosing tasks ------------------------------------------------------------------------------

/** Survey answer "what do you want to improve" → the slot it is about. */
const FOCUS_SLOT: Readonly<Partial<Record<string, WeeklyTaskSlot>>> = {
  nutrition: 'food',
  strength: 'move',
  cardio: 'move',
  sleep: 'body',
  mind: 'body',
  habits: 'body',
};

/** The three tasks of a new plan; what matters most to the user comes first. */
export function defaultWeeklyTasks(input: { plannedSessions: number; hasProteinTarget: boolean; focus?: readonly string[] }): WeeklyTask[] {
  const focus = input.focus ?? [];
  const cardio = focus.indexOf('cardio');
  const strength = focus.indexOf('strength');
  const task = (code: WeeklyTaskCode, target = WEEKLY_TASK_INFO[code].target): WeeklyTask => ({ code, target });
  const bySlot: Record<WeeklyTaskSlot, WeeklyTask> = {
    food: task(input.hasProteinTarget ? 'protein_days' : 'meals_days'),
    move:
      input.plannedSessions > 0
        ? task('sessions', inRange(input.plannedSessions, 'sessions'))
        : cardio >= 0 && (strength < 0 || cardio < strength)
          ? task('walk_20')
          : task('any_sessions', 2),
    body: task('checkin_days'),
  };
  const first = focus.map((f) => FOCUS_SLOT[f]).find((s) => s !== undefined);
  const slots: readonly WeeklyTaskSlot[] = ['food', 'move', 'body'];
  return [...slots].sort((a, b) => Number(b === first) - Number(a === first)).map((s) => bySlot[s]);
}

/**
 * Choices for "change this task": the current one first, then the others of its slot, with their
 * usual target and ready to store. Leave out the codes the other tasks of the week already use.
 */
export function taskAlternatives(code: WeeklyTaskCode, input: { plannedSessions: number; bedtimes: readonly number[] }): WeeklyTask[] {
  const planned = input.plannedSessions > 0;
  const current = code === 'sessions' && !planned ? 'any_sessions' : code;
  const others = CODES.filter(
    (c) => c !== current && c !== 'lunch_days' && WEEKLY_TASK_INFO[c].slot === WEEKLY_TASK_INFO[current].slot && (c !== 'sessions' || planned),
  );
  return [current, ...others].map((c) => {
    if (c === 'sessions') return { code: c, target: inRange(input.plannedSessions, c) };
    if (c === 'bedtime') return { code: c, target: WEEKLY_TASK_INFO[c].target, atMin: bedtimeGoal(input.bedtimes) };
    return { code: c, target: WEEKLY_TASK_INFO[c].target };
  });
}

/**
 * Stored tasks as they are today: `sessions` follows the calendar of the week. With nothing planned
 * it becomes `any_sessions` with the stored target (dropped when that one is there already).
 */
export function resolveWeeklyTasks(tasks: readonly WeeklyTask[], plannedSessions: number): WeeklyTask[] {
  return tasks.flatMap((t): WeeklyTask[] => {
    if (t.code !== 'sessions') return [t];
    if (plannedSessions > 0) return [{ code: 'sessions', target: inRange(plannedSessions, 'sessions') }];
    return tasks.some((o) => o.code === 'any_sessions') ? [] : [{ code: 'any_sessions', target: inRange(t.target, 'any_sessions') }];
  });
}

/**
 * Bedtime to aim for: a quarter of an hour before the usual one (median), to 5 minutes, no earlier than
 * 21:30. Later than the limit of the daily score it moves towards that limit, half an hour at most:
 * asking somebody who sleeps at 1:00 for 23:30 at once would only fail. `bedtimes`: minutes after
 * midnight as stored.
 */
export function bedtimeGoal(bedtimes: readonly number[]): number {
  const known = bedtimes.filter((m) => Number.isFinite(m)).map(normalizeBedtime);
  if (known.length < MIN_NIGHTS_FOR_BEDTIME) return DEFAULT_BEDTIME_MIN;
  const usual = median(known)!;
  const goal = Math.max(Math.min(usual - BEDTIME_STEP.least, BEDTIME_LIMIT_MIN), usual - BEDTIME_STEP.most);
  return Math.max(EARLIEST_BEDTIME_MIN, Math.floor(goal / 5) * 5);
}

// The choice of the weekly meeting ------------------------------------------------------------

/** "Make it lighter". `plannedSessions`: of the week the tasks are for. */
export function lighterTasks(tasks: readonly WeeklyTask[], plannedSessions: number): WeeklyTask[] {
  const lighter = resolveWeeklyTasks(tasks, plannedSessions).map((t): WeeklyTask => {
    const target = Math.max(1, t.target - (t.code === 'checkin_days' ? 2 : 1));
    // Fewer than the calendar has, so no longer "as planned".
    return t.code === 'sessions' ? { code: 'any_sessions', target } : { ...t, target };
  });
  return lighter.filter((t, i) => lighter.findIndex((o) => o.code === t.code) === i);
}

/** The task that would help with what the meeting found. */
const TASK_FOR_FINDING: Readonly<Record<WeekFindingCode, WeeklyTaskCode>> = {
  sleep_kcal: 'bedtime',
  training_sleep: 'bedtime',
  weekend_kcal: 'meals_days',
  training_protein: 'protein_days',
};
/** Offered in this order when the finding asks for nothing new. One more task starts small. */
const EXTRA_TASKS: readonly { code: WeeklyTaskCode; target: number }[] = [
  { code: 'bedtime', target: 4 },
  { code: 'water_days', target: 5 },
  { code: 'fiber_days', target: 5 },
  { code: 'walk_20', target: 3 },
];

/** "Add one task": `null` when the week is full. */
export function addableTask(input: { tasks: readonly WeeklyTask[]; finding: WeekFindingCode | null; bedtimes: readonly number[] }): WeeklyTask | null {
  if (input.tasks.length >= MAX_WEEKLY_TASKS) return null;
  const free = (code: WeeklyTaskCode): boolean => !input.tasks.some((t) => t.code === code);
  const wanted = input.finding && TASK_FOR_FINDING[input.finding];
  const code = wanted && free(wanted) ? wanted : EXTRA_TASKS.find((t) => free(t.code))?.code;
  if (!code) return null;
  const target = EXTRA_TASKS.find((t) => t.code === code)?.target ?? WEEKLY_TASK_INFO[code].target;
  return code === 'bedtime' ? { code, target, atMin: bedtimeGoal(input.bedtimes) } : { code, target };
}

/**
 * After a week with too little data: three small tasks, the user picks one. `daysLeft`: days of that
 * week still ahead, fewer than seven when the meeting is held on Tuesday or Wednesday.
 */
export function thinWeekTasks(plannedSessions: number, daysLeft = 7): WeeklyTask[] {
  return [
    { code: 'lunch_days', target: Math.min(WEEKLY_TASK_INFO.lunch_days.target, daysLeft) },
    { code: 'checkin_days', target: 3 },
    { code: 'any_sessions', target: plannedSessions > 0 ? Math.min(2, inRange(plannedSessions, 'any_sessions')) : 2 },
  ];
}

// Storage -------------------------------------------------------------------------------------

/**
 * `weekly_plans.tasks` → tasks, `null` when the list cannot be used: 1–4 known codes, whole targets
 * from 1 to the most of the task, no code twice. A bedtime without a usable time gets 23:15.
 */
export function parseWeeklyTasks(value: unknown): WeeklyTask[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_WEEKLY_TASKS) return null;
  const tasks: WeeklyTask[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== 'object' || item === null) return null;
    const raw = item as Record<string, unknown>;
    const code = CODES.find((c) => c === raw.code);
    const target = raw.target;
    if (!code || tasks.some((t) => t.code === code)) return null;
    if (typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > WEEKLY_TASK_INFO[code].max) return null;
    tasks.push(code === 'bedtime' ? { code, target, atMin: parseBedtime(raw.atMin) } : { code, target });
  }
  return tasks;
}

function parseBedtime(value: unknown): number {
  const ok = typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 36 * 60;
  return ok ? normalizeBedtime(value) : DEFAULT_BEDTIME_MIN;
}
