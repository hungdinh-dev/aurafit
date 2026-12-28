/** One exercise's logged sets grouped by workout, for its history (WRK-43). */
import { time, workout } from '@aurafit/core';

export interface ExerciseSession {
  /** Null for sets saved without a session. */
  sessionId: string | null;
  /** Local day of the first set. */
  date: time.LocalDate;
  sets: workout.SetLog[];
  tonnageKg: number;
}

/** Newest first; the sets of each workout in the order they were done. */
export function exerciseSessions(logs: readonly workout.SetLog[], slug: string, timeZone: string): ExerciseSession[] {
  const byKey = new Map<string, workout.SetLog[]>();
  const ordered = logs
    .filter((s) => s.exerciseSlug === slug)
    .sort((a, b) => (a.completedAt === b.completedAt ? (a.setNo ?? 0) - (b.setNo ?? 0) : a.completedAt < b.completedAt ? -1 : 1));
  for (const s of ordered) {
    const key = s.sessionId ?? `day:${time.localDate(s.completedAt, timeZone)}`;
    const list = byKey.get(key);
    if (list) list.push(s);
    else byKey.set(key, [s]);
  }
  return [...byKey.values()]
    .map((sets) => ({
      sessionId: sets[0]!.sessionId ?? null,
      date: time.localDate(sets[0]!.completedAt, timeZone),
      sets,
      tonnageKg: sets.filter(workout.isWorkingSet).reduce((sum, s) => sum + workout.setTonnageKg(s), 0),
    }))
    .reverse();
}
