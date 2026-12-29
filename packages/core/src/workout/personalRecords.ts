/**
 * WRK-07 – every personal record in a training history, oldest first. Records are derived data: the
 * nightly `close-day` rebuilds the rows of `personal_records` for the exercises trained lately, so
 * edited, deleted and late-logged sets correct them.
 */
import { detectPersonalRecords, type PersonalBests, type PersonalRecordKind } from './oneRm';
import type { SetLog } from './types';

/** A logged set with its ids. `exerciseSlug` may be any stable key of the exercise (slug or id). */
export interface RecordSet extends SetLog {
  id: string;
  sessionId: string;
}

export interface PersonalRecordRow {
  exerciseSlug: string;
  kind: PersonalRecordKind;
  value: number;
  setId: string;
  achievedAt: string;
  /** First value of its kind for the exercise: a starting point, not something to celebrate. */
  isFirst: boolean;
}

/**
 * One row per session, exercise and kind that beat everything before it (a session with three better
 * sets gives one record, its best). Same rules as the workout summary (`detectPersonalRecords`).
 */
export function buildPersonalRecords(sets: readonly RecordSet[]): PersonalRecordRow[] {
  const sorted = [...sets].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt));
  const groups = new Map<string, RecordSet[]>();
  for (const s of sorted) {
    const key = `${s.exerciseSlug}\n${s.sessionId}`;
    const group = groups.get(key);
    if (group) group.push(s);
    else groups.set(key, [s]);
  }
  const bests = new Map<string, PersonalBests>();
  const out: PersonalRecordRow[] = [];
  for (const group of groups.values()) {
    const exerciseSlug = group[0]!.exerciseSlug;
    const best = bests.get(exerciseSlug) ?? {};
    for (const hit of detectPersonalRecords(group, best, { countFirstAsPr: true })) {
      const set = hit.set as RecordSet;
      out.push({
        exerciseSlug,
        kind: hit.kind,
        value: hit.value,
        setId: set.id,
        achievedAt: set.completedAt,
        isFirst: hit.previous === null,
      });
      best[hit.kind] = hit.value;
    }
    bests.set(exerciseSlug, best);
  }
  return out.sort((a, b) => Date.parse(a.achievedAt) - Date.parse(b.achievedAt));
}
