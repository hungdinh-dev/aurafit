// WRK-07: `personal_records` is derived from the logged sets (core `buildPersonalRecords`). It is
// rebuilt for the exercises trained lately, so edited, deleted and late sets correct it.
import type { Json } from '@aurafit/db';
import { buildPersonalRecords } from '../../../packages/core/src/workout/personalRecords.ts';
import type { Db } from '../_shared/supabase.ts';
import { fetchAll } from './load.ts';
import type { RecordRow, SetRow, WindowRows } from './types.ts';

/** `progression_level` rows (calisthenics) do not come from sets. */
const fromSets = (r: RecordRow) => r.kind !== 'progression_level';

/**
 * Exercises with sets in the window (or in an older session that ended only now), and those with a
 * record whose set was deleted. Pure.
 */
export function exercisesToRebuild(rows: WindowRows): string[] {
  return [...new Set([
    ...rows.workout_sessions.filter((w) => w.local_date >= rows.from || w.status === 'completed')
      .flatMap((w) => w.set_logs.map((s) => s.exercise_id)),
    ...rows.personal_records.filter((r) => fromSets(r) && r.set_log_id === null).map((r) => r.exercise_id),
  ])].sort();
}

/** Every record in these sets, as rows. Pure. */
export function recordRows(sets: readonly SetRow[]): RecordRow[] {
  return buildPersonalRecords(sets.map((s) => ({
    id: s.id,
    sessionId: s.session_id,
    exerciseSlug: s.exercise_id,
    loadKg: s.load_kg === null ? null : Number(s.load_kg),
    addedLoadKg: s.added_load_kg === null ? null : Number(s.added_load_kg),
    reps: s.reps,
    durationSec: s.duration_sec,
    isWarmup: s.is_warmup,
    completedAt: s.completed_at,
  }))).map((r) => ({
    exercise_id: r.exerciseSlug, kind: r.kind, value: r.value, set_log_id: r.setId, achieved_at: r.achievedAt, is_first: r.isFirst,
  }));
}

const keyOf = (r: RecordRow) =>
  [r.kind, r.set_log_id, Number(r.value).toFixed(2), Date.parse(r.achieved_at), r.is_first].join('|');

/** Exercises whose stored rows are not what their sets say. Pure. */
export function outdatedExercises(exercises: readonly string[], stored: readonly RecordRow[], next: readonly RecordRow[]): string[] {
  const keys = (rows: readonly RecordRow[], id: string) =>
    rows.filter((r) => r.exercise_id === id && fromSets(r)).map(keyOf).sort().join('\n');
  return exercises.filter((id) => keys(stored, id) !== keys(next, id));
}

export interface RebuiltRecords {
  /** Exercises whose rows were replaced, and all their new rows. */
  exercises: string[];
  records: RecordRow[];
}

/** The rows as they are once the records have been replaced. Pure. */
export function withRecords(rows: WindowRows, rebuilt: RebuiltRecords): WindowRows {
  const ids = new Set(rebuilt.exercises);
  return {
    ...rows,
    personal_records: [...rows.personal_records.filter((r) => !fromSets(r) || !ids.has(r.exercise_id)), ...rebuilt.records],
  };
}

/** Reads the sets, compares and (not in a dry run) replaces what differs. `all` = every exercise of the user. */
export async function rebuildRecords(admin: Db, rows: WindowRows, opts: { all: boolean; dryRun: boolean }): Promise<RebuiltRecords> {
  const lately = exercisesToRebuild(rows);
  if (!opts.all && lately.length === 0) return { exercises: [], records: [] };
  const [sets, stored] = await Promise.all([
    fetchAll((a, b) => {
      const q = admin.from('set_logs')
        .select('id, session_id, exercise_id, load_kg, added_load_kg, reps, duration_sec, is_warmup, completed_at, workout_sessions!inner(status)')
        .eq('user_id', rows.user_id).in('workout_sessions.status', ['completed', 'in_progress']);
      return (opts.all ? q : q.in('exercise_id', lately)).order('id').range(a, b);
    }),
    fetchAll((a, b) => {
      const q = admin.from('personal_records').select('exercise_id, kind, value, set_log_id, achieved_at, is_first').eq('user_id', rows.user_id);
      return (opts.all ? q : q.in('exercise_id', lately)).order('id').range(a, b);
    }),
  ]);
  // `rows` already knows which open sessions ended in this run (nothing is stored in a dry run).
  const ended = new Set(rows.workout_sessions.filter((w) => w.status === 'completed').map((w) => w.id));
  const next = recordRows(sets.filter((s) => s.workout_sessions.status === 'completed' || ended.has(s.session_id)));
  const ids = [...new Set([...lately, ...next.map((r) => r.exercise_id), ...stored.map((r) => r.exercise_id)])];
  const exercises = outdatedExercises(ids, stored, next);
  const records = next.filter((r) => exercises.includes(r.exercise_id));
  if (exercises.length > 0 && !opts.dryRun) {
    const { error } = await admin.rpc('replace_personal_records', {
      p_user: rows.user_id, p_exercises: exercises, p_rows: records as unknown as Json,
    });
    if (error) throw error;
  }
  return { exercises, records };
}
