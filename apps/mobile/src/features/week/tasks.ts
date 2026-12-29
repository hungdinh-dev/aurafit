/** Swapping one weekly task for another (board P6 "Đổi việc"). Pure – tested. */
import { coach } from '@aurafit/core';

/** What the task at `index` can become: itself first, then its alternatives that are not in the list yet. */
export function taskOptions(
  tasks: readonly coach.WeeklyTask[],
  index: number,
  input: { plannedSessions: number; bedtimes: readonly number[] },
): coach.WeeklyTask[] {
  const current = tasks[index];
  if (!current) return [];
  const others = new Set(tasks.filter((_, i) => i !== index).map((x) => x.code));
  return coach.taskAlternatives(current.code, input).filter((x) => !others.has(x.code));
}

/**
 * The list to store after the task at `index` of `tasks` (as shown) became `next`. The others keep
 * their stored form: "as planned" stays "as planned" in a week without sessions.
 */
export function swapTask(
  stored: readonly coach.WeeklyTask[],
  tasks: readonly coach.WeeklyTask[],
  index: number,
  next: coach.WeeklyTask,
): coach.WeeklyTask[] {
  const byCode = (code: coach.WeeklyTaskCode) => stored.find((x) => x.code === code);
  return tasks.map((shown, i) => {
    if (i === index) return next;
    return byCode(shown.code) ?? (shown.code === 'any_sessions' ? byCode('sessions') : undefined) ?? shown;
  });
}
