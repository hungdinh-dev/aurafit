// A closed day as an earlier run stored it (`daily_scores`) → core records. Days closed before
// 2026-12-30 lack the newer keys of `breakdown`: they are read from the day's events instead.
import type { CoachEvent } from '../../../packages/core/src/coach/closeDay.ts';
import { type StoredDay, streakFromEvents } from '../../../packages/core/src/coach/recompute.ts';
import type { DayRecord, Strictness } from '../../../packages/core/src/coach/types.ts';
import type { ScoreRow } from './types.ts';

const RESULTS = new Set<string>(['excellent', 'pass', 'fail', 'incomplete']);
const OUTCOMES = new Set<unknown>(['extended', 'protected', 'held', 'pending', 'lost', 'none']);

/** A jsonb value as a plain object ({} when it is none). */
export function asObject(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** daily_scores row → core DayRecord (stored verbatim in breakdown.record). */
export function toRecord(row: ScoreRow): DayRecord {
  const stored = asObject(asObject(row.breakdown).record);
  if (typeof stored.localDate === 'string' && typeof stored.criteria === 'object' && stored.criteria !== null) {
    return stored as unknown as DayRecord;
  }
  // Rows written without a record (should not happen): conservative reconstruction.
  return {
    localDate: row.local_date,
    total: row.total,
    result: (RESULTS.has(row.result) ? row.result : 'fail') as DayRecord['result'],
    freeDay: row.is_free_day ? 'quota' : 'none',
    shieldUsed: row.shield_used,
    criteria: {
      loggedFullDay: false, kcalInRange: false, proteinMet: false, sugarMet: false, belowFloor: false,
      sleepMet: false, wakeOnTime: null, bedtimeOk: null, waterMet: false, workoutsScheduled: 0,
      workoutsCompleted: 0, tasksScheduled: 0, tasksCompleted: 0, weighed: null,
    },
    strengthTrendPct: null,
    bodyProgressScore: null,
  };
}

export function storedEvents(row: ScoreRow): CoachEvent[] {
  const events = asObject(row.breakdown).events;
  return Array.isArray(events) ? (events as CoachEvent[]) : [];
}

/** What the last run gave for the day (streak, XP, ⭐ fragment): core never takes it back. */
export function toStoredDay(row: ScoreRow): StoredDay {
  const b = asObject(row.breakdown);
  const events = storedEvents(row);
  const old = streakFromEvents(events);
  const oldXp = events.find((e) => e.type === 'xp_gained');
  return {
    record: toRecord(row),
    pillars: {
      nutrition: row.nutrition_pts, sleep: row.sleep_pts, training: row.training_pts,
      water: row.water_pts, tasks: row.tasks_pts, weight: row.weight_pts,
    },
    strictness: row.strictness as Strictness,
    streakOutcome: OUTCOMES.has(b.streak_outcome) ? (b.streak_outcome as StoredDay['streakOutcome']) : old.outcome,
    streakAfter: typeof b.streak_after === 'number' ? b.streak_after : old.streak,
    xp: typeof b.xp_gained === 'number' ? b.xp_gained : (oldXp?.xp ?? 0),
    excellentRewarded: typeof b.excellent_rewarded === 'boolean'
      ? b.excellent_rewarded
      : events.some((e) => e.type === 'excellent_day'),
  };
}
