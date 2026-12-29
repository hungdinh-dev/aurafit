/**
 * Decisions of the weekly meeting screen (HLT-07): what to show, which days to ask about, what each
 * choice does to next week. Pure, tested in `__tests__/model.test.ts`. The rules behind the numbers
 * are core's (`coach/weekReview`, `weeklyTasks`).
 */
import { coach, time } from '@aurafit/core';

// Which screen ---------------------------------------------------------------------------------

export type MeetingView =
  | { kind: 'loading' | 'error' | 'noPlan' }
  | { kind: 'meeting'; weekStart: string }
  /** Nothing to hold now, but this or last week's meeting is done. */
  | { kind: 'done'; weekStart: string }
  | { kind: 'closed'; date: string };

export function meetingView(input: {
  isLoading: boolean;
  /** Nothing could be loaded. */
  failed: boolean;
  today: string;
  /** Null without a goal, and for a guest. */
  planStart: string | null;
  /** The meeting this visit is about: it stays the one after it was saved. */
  week: string | null;
  doneWeeks: readonly string[];
}): MeetingView {
  const { today, planStart, week, doneWeeks } = input;
  if (week) return { kind: 'meeting', weekStart: week };
  if (input.isLoading) return { kind: 'loading' };
  if (input.failed) return { kind: 'error' };
  if (!planStart) return { kind: 'noPlan' };
  const date = coach.nextMeetingDate({ today, planStart, doneWeeks });
  const thisWeek = time.startOfWeek(today);
  // A meeting from before a new goal is not about these 12 weeks.
  const { firstMonday } = coach.planWeekOf(planStart, planStart);
  const done = [thisWeek, time.addDays(thisWeek, -7)].find((w) => w >= firstMonday && doneWeeks.includes(w));
  // On the Sunday itself "opens at 17:00" helps more than what was agreed for the week now ending.
  return done && date !== today ? { kind: 'done', weekStart: done } : { kind: 'closed', date };
}

// Which page -----------------------------------------------------------------------------------

export type MeetingStep = 1 | 2 | 3 | 4;
export type MeetingPage = 'days' | 'compare' | 'finding' | 'next' | 'thin';

const hasFood = (d: coach.WeekDay): boolean => (d.kcal ?? 0) > 0;
const isOpen = (d: coach.WeekDay): boolean => d.state === 'low' || d.state === 'empty';

/**
 * Too few days with food whatever the user answers: no questions then, straight to one small task.
 * A low day still counts here, because "I really ate this little" would make it a full one.
 */
export function isThinWeek(days: readonly coach.WeekDay[]): boolean {
  const usable = days.filter((d) => d.state === 'logged' || d.state === 'confirmed' || ((d.state === 'low' || d.state === 'skipped') && hasFood(d)));
  return !coach.weekIsEnough({ loggedDays: usable.length });
}

const LATER_PAGES = { 2: 'compare', 3: 'finding', 4: 'next' } as const;

export function meetingPage(step: MeetingStep, week: { enough: boolean; days: readonly coach.WeekDay[] }): MeetingPage {
  if (step === 1) return isThinWeek(week.days) ? 'thin' : 'days';
  return week.enough ? LATER_PAGES[step] : 'thin';
}

// Step 1 ---------------------------------------------------------------------------------------

/** Days to ask about, oldest first. An answered one stays, so the answer can be changed. */
export function askedDays(days: readonly coach.WeekDay[]): coach.WeekDay[] {
  return days.filter((d) => isOpen(d) || d.state === 'skipped' || d.state === 'confirmed');
}

export function daysLeft(days: readonly coach.WeekDay[]): number {
  return days.filter(isOpen).length;
}

/** From this many open days on, one tap can leave them all out: seven cards would not be two minutes. */
const MANY_OPEN_DAYS = 3;

/** The days that one answer covers; empty when there are only one or two, which are quicker one by one. */
export function daysForOneAnswer(days: readonly coach.WeekDay[]): string[] {
  const open = days.filter(isOpen).map((d) => d.date);
  return open.length >= MANY_OPEN_DAYS ? open : [];
}

/** The answer a day has now. */
export function markOf(day: coach.WeekDay): coach.IntakeMark | null {
  return day.state === 'skipped' ? 'skip' : day.state === 'confirmed' ? 'complete' : null;
}

/** Monday to Sunday; `day` is null before the user was here. */
export function weekColumns(weekStart: string, days: readonly coach.WeekDay[]): { date: string; day: coach.WeekDay | null }[] {
  return time.weekDates(weekStart).map((date) => ({ date, day: days.find((d) => d.date === date) ?? null }));
}

/**
 * After a thin week: three small tasks to pick one from. Looked back on late, on Tuesday or Wednesday,
 * the week they are for is already running: "every day" means the days that are left.
 */
export function thinTasks(plannedNext: number, nextStart: string, today: string): coach.WeeklyTask[] {
  const from = time.maxDate(nextStart, today);
  return coach.thinWeekTasks(plannedNext, time.diffDays(from, time.endOfWeek(nextStart)) + 1);
}

// Step 4 ---------------------------------------------------------------------------------------

export type NextWeekChoice = 'keep' | 'add' | 'lighter';

export type NextWeekChoices = {
  keep: { tasks: number; sameTargets: boolean };
  /** Null when the week is full. */
  add: { task: coach.WeeklyTask; fromFinding: boolean } | null;
  /** Times fewer per task; null when nothing can be made lighter. */
  lighter: { least: number; most: number; tasks: number } | null;
  /** The one that gets the tag. */
  suggested: NextWeekChoice;
};

export function nextWeekChoices(input: {
  /** As stored; `current` = this week's as they were counted. */
  stored: readonly coach.WeeklyTask[];
  current: readonly coach.WeeklyTask[];
  plannedNext: number;
  tally: { done: number; target: number };
  /** Null as well when the user said it is not true for them. */
  finding: coach.WeekFindingCode | null;
  bedtimes: readonly number[];
}): NextWeekChoices {
  const { stored, current, plannedNext, tally, finding, bedtimes } = input;
  const next = coach.resolveWeeklyTasks(stored, plannedNext);
  const sameTargets = next.length === current.length && next.every((n, i) => n.code === current[i]!.code && n.target === current[i]!.target);

  const task = coach.addableTask({ tasks: stored, finding, bedtimes });
  // The task the finding asks for may be there already: then the one offered has nothing to do with it.
  const wanted = finding ? coach.addableTask({ tasks: [], finding, bedtimes })?.code : null;
  const add = task ? { task, fromFinding: task.code === wanted } : null;

  const light = coach.lighterTasks(stored, plannedNext);
  const cuts = next.map((n) => n.target - (light.find((l) => l.code === n.code || (n.code === 'sessions' && l.code === 'any_sessions'))?.target ?? 0));
  const cut = cuts.filter((c) => c > 0);
  const lighter = cut.length > 0 ? { least: Math.min(...cuts), most: Math.max(...cuts), tasks: cut.length } : null;

  // Our own rule: after a week where less than half worked out, more is never the suggestion.
  const underHalf = tally.target > 0 && tally.done < tally.target / 2;
  const suggested = underHalf && lighter ? 'lighter' : add?.fromFinding ? 'add' : 'keep';
  return { keep: { tasks: next.length, sameTargets }, add, lighter, suggested };
}

/** A pattern the user said no to neither brings a task nor a tag. */
export const answeredNo = (answer: 'yes' | 'no' | null): boolean => answer === 'no';

/** The choice picked earlier may be gone, e.g. "add one" once the week is full. */
export function isOffered(choices: NextWeekChoices, choice: NextWeekChoice | null): choice is NextWeekChoice {
  return choice !== null && choices[choice] !== null;
}

export type CalorieState = 'none' | 'waiting' | 'offer' | 'answered';

/** What step 4 still needs before the week can be set: a choice, then an answer about the calories. */
export function stillOpen(choice: NextWeekChoice | null, calories: CalorieState): 'choice' | 'calories' | null {
  if (choice === null) return 'choice';
  return calories === 'offer' ? 'calories' : null;
}

/** The calorie card. After the wait nothing appears any more: a late proposal is on the Plan tab. */
export function calorieState(c: { waiting: boolean; gaveUp: boolean; hasAnswer: boolean; hasOffer: boolean }): CalorieState {
  if (c.waiting && !c.gaveUp) return 'waiting';
  if (c.hasAnswer) return 'answered';
  return c.hasOffer && !c.gaveUp ? 'offer' : 'none';
}

// Saved with the meeting -----------------------------------------------------------------------

/** The numbers shown, small enough for `weekly_meetings.facts` (≤ 4 KB). */
export function meetingFacts(
  week: { tally: { done: number; target: number }; loggedDays: number; weighIns: number; nights: number; rows: readonly coach.CompareRow[] },
  added: coach.WeeklyTaskCode | null,
): object {
  const { tally, loggedDays, weighIns, nights, rows } = week;
  return { tally, loggedDays, weighIns, nights, rows, added };
}

/** The task a finished meeting added, null when it added none. */
export function addedTask(facts: unknown): coach.WeeklyTaskCode | null {
  const code = typeof facts === 'object' && facts !== null ? (facts as { added?: unknown }).added : null;
  return typeof code === 'string' && code in coach.WEEKLY_TASK_INFO ? (code as coach.WeeklyTaskCode) : null;
}
