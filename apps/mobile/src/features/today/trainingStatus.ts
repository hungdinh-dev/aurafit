/**
 * What the "Tập luyện" row on Today says about the selected day (UI-07 point 3). It used to look only
 * at burned calories, so a scheduled day read "Nghỉ" until the workout was saved.
 * Pure – unit tested in `__tests__/trainingStatus.test.ts`.
 */
export type TrainingStatus =
  /** A workout was saved that day; `name` = its planned session, null for a free workout. */
  | { kind: 'done'; name: string | null }
  /** A session is scheduled and not trained yet (today). */
  | { kind: 'planned'; name: string; exercises: number }
  /** A past day whose session was not trained. */
  | { kind: 'missed'; name: string }
  /** No weights session, but movement was logged. */
  | { kind: 'active'; kcal: number }
  /** No weights session; a sport is on the calendar. */
  | { kind: 'sport'; sport: string }
  /** A weights day without a session to name: the survey's training days, no program yet. */
  | { kind: 'trainingDay'; missed: boolean }
  | { kind: 'rest' };

export interface TrainingDayInput {
  isToday: boolean;
  planned: { name: string; exercises: readonly unknown[] } | null;
  /** Completed workouts of the day. */
  completed: number;
  doneName: string | null;
  /** Sport code of the calendar's activity that day. */
  sport: string | null;
  activeKcal: number;
  /** `useTrainingDay`: the answer every other card uses. */
  trainingDay: boolean;
}

export function trainingStatus(d: TrainingDayInput): TrainingStatus {
  if (d.completed > 0) return { kind: 'done', name: d.doneName ?? d.planned?.name ?? null };
  if (d.planned) {
    return d.isToday
      ? { kind: 'planned', name: d.planned.name, exercises: d.planned.exercises.length }
      : { kind: 'missed', name: d.planned.name };
  }
  if (d.activeKcal > 0) return { kind: 'active', kcal: d.activeKcal };
  if (d.sport) return { kind: 'sport', sport: d.sport };
  return d.trainingDay ? { kind: 'trainingDay', missed: !d.isToday } : { kind: 'rest' };
}

/** The day has training on the plan that is not logged yet: not a rest day. */
export const isTrainingLeft = (s: TrainingStatus): boolean =>
  s.kind === 'planned' || s.kind === 'missed' || s.kind === 'sport' || s.kind === 'trainingDay';
