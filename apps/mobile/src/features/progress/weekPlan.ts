/** Planned sessions of a calendar week, read from the active program (WRK-44). Pure, tested. */
import { time, workout } from '@aurafit/core';

import type { ActiveProgram, PlanSession } from '@/features/workout/api';
import { programWeek } from '@/features/workout/plan';
import { scheduleSlots } from '@/features/workout/schedule';
import { displaySessionName } from '@/features/workout/split';

type WeekProgram = Pick<ActiveProgram, 'startedOn' | 'totalWeeks' | 'scheduleMode' | 'sessions'>;

export function planDay(session: Pick<PlanSession, 'id' | 'name' | 'exercises'>, date: string | null): workout.PlanDay {
  return { id: session.id, name: displaySessionName(session.name), date, exercises: session.exercises };
}

/** What the program schedules from Monday `week` to Sunday; null when it had not started yet. */
export function scheduledWeek(program: WeekProgram | null, week: string): workout.PlanDay[] | null {
  const end = time.addDays(week, 6);
  if (!program || program.startedOn > end) return null;
  const from = time.maxDate(week, program.startedOn);
  if (program.scheduleMode === 'rotation') {
    const weekNo = programWeek(program.startedOn, from, program.totalWeeks);
    return program.sessions.filter((s) => s.weekNo === weekNo).map((s) => planDay(s, null));
  }
  return time.datesBetween(from, end).flatMap((date) => {
    const weekNo = programWeek(program.startedOn, date, program.totalWeeks);
    return program.sessions.filter((s) => s.weekNo === weekNo && s.dayOfWeek === time.isoWeekday(date)).map((s) => planDay(s, date));
  });
}

/** The usual week from `week` on (no deload), for the hints: ids open the day editor. */
export function usualWeek(program: ActiveProgram | null, week: string): workout.PlanDay[] {
  if (!program) return [];
  return scheduleSlots(program, week).flatMap((s) => (s.session ? [planDay(s.session, null)] : []));
}
