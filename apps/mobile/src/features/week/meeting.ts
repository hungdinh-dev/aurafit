/**
 * Small decisions of the weekly meeting (HLT-07) that sit between core and the screen: which patterns
 * not to show again, and what each choice makes of next week's tasks. Pure – tested.
 */
import { coach, time } from '@aurafit/core';

export type MeetingChoice = 'keep' | 'add' | 'lighter' | 'thin';

/** Our own rule: a pattern comes back after four weeks at the earliest. */
export const FINDING_REST_WEEKS = 4;

/**
 * Patterns not to show at the meeting of `weekStart`: the ones the user said no to, for good, and the
 * ones shown in the last four weeks.
 */
export function hiddenFindings(
  meetings: readonly { week_start: string; finding: string | null; finding_answer: string | null }[],
  weekStart: string,
): coach.WeekFindingCode[] {
  const since = time.addWeeks(weekStart, -FINDING_REST_WEEKS);
  const codes = meetings
    .filter((m) => m.finding && m.week_start < weekStart && (m.finding_answer === 'no' || m.week_start >= since))
    .map((m) => m.finding as coach.WeekFindingCode);
  return [...new Set(codes)];
}

/** Food of a day the user wants left out: as if nothing was logged. */
export function withoutSkipped(
  facts: readonly coach.WeekFact[],
  marks: Readonly<Record<string, coach.IntakeMark>>,
): coach.WeekFact[] {
  return facts.map((f) => (marks[f.date] === 'skip' ? { ...f, kcal: null, proteinG: 0, fiberG: null, slots: [] } : f));
}

/**
 * Tasks to store for next week; show them through `coach.resolveWeeklyTasks`. "As planned" is stored
 * as such, so it follows the training calendar again when a week without sessions is over.
 */
export function tasksOfChoice(input: {
  choice: MeetingChoice;
  tasks: readonly coach.WeeklyTask[];
  added: coach.WeeklyTask | null;
  /** The one task picked after a thin week. */
  thin: coach.WeeklyTask | null;
  /** Sessions on next week's training calendar. */
  plannedNext: number;
}): coach.WeeklyTask[] {
  const { choice, tasks, added, thin, plannedNext } = input;
  if (choice === 'thin' && thin) return [thin];
  if (choice === 'lighter') return coach.lighterTasks(tasks, plannedNext);
  return choice === 'add' && added ? [...tasks, added] : [...tasks];
}
