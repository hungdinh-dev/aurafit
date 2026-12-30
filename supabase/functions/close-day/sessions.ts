// WRK-26: workouts nobody ended. Core `autoEndSession` decides how they end (after `idleHours` without
// a set, ADM-22); a completed one moves the A → B → C pointer of a rotation program, as ending it in the app does.
import { advanceRotation } from '../../../packages/core/src/workout/schedule.ts';
import { autoEndSession } from '../../../packages/core/src/workout/sessionEnd.ts';
import type { Db } from '../_shared/supabase.ts';
import type { WindowRows } from './types.ts';

export interface EndedSession {
  id: string;
  status: 'completed' | 'cancelled';
  /** Stored as given: a rounded value can be earlier than `started_at`. */
  ended_at: string;
  /** Minutes from that end to now: the silence when the session was ended. `null` without a set. */
  idle_gap_min: number | null;
  /** Pointer move of the rotation program, when this session was the one that was due. */
  rotation: { from: number; to: number } | null;
}

/** The open sessions that end by themselves now, oldest first. Pure. */
export function planSessionEnds(rows: WindowRows, now: Date, idleHours?: number): EndedSession[] {
  const program = rows.programs?.schedule_mode === 'rotation' ? rows.programs : null;
  const indexOf = new Map(rows.planned_sessions.map((s) => [s.id, s.rotation_index]));
  const sessionCount = new Set([...indexOf.values()].filter((i) => i !== null)).size;
  let pointer = program?.next_rotation_index ?? null;
  const out: EndedSession[] = [];
  const open = rows.workout_sessions
    .filter((w) => w.status === 'in_progress')
    .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  for (const w of open) {
    const end = autoEndSession({ startedAt: w.started_at, setTimes: w.set_logs.map((s) => s.completed_at), now, idleHours });
    if (!end) continue;
    let rotation: EndedSession['rotation'] = null;
    if (program && end.status === 'completed' && pointer !== null && indexOf.get(w.planned_session_id ?? '') === pointer) {
      rotation = { from: pointer, to: advanceRotation(pointer, sessionCount) };
      pointer = rotation.to;
    }
    // The column takes a day at most.
    const idle_gap_min = end.status === 'completed'
      ? Math.min(1440, Math.floor((now.getTime() - Date.parse(end.endedAt)) / 60_000))
      : null;
    out.push({ id: w.id, status: end.status, ended_at: end.endedAt, idle_gap_min, rotation });
  }
  return out;
}

/** The rows as they are once those sessions have ended. Pure. */
export function withSessionEnds(rows: WindowRows, ended: readonly EndedSession[]): WindowRows {
  const status = new Map(ended.map((e) => [e.id, e.status]));
  return {
    ...rows,
    workout_sessions: rows.workout_sessions.map((w) => ({ ...w, status: status.get(w.id) ?? w.status })),
  };
}

export async function storeSessionEnds(admin: Db, rows: WindowRows, ended: readonly EndedSession[]): Promise<void> {
  for (const e of ended) {
    // Only a session that is still open: the app may have ended it in the meantime.
    const { data, error } = await admin.from('workout_sessions').update({ status: e.status, ended_at: e.ended_at, idle_gap_min: e.idle_gap_min })
      .eq('id', e.id).eq('status', 'in_progress').select('id');
    if (error) throw error;
    if (!data?.length || !e.rotation || !rows.programs) continue;
    const moved = await admin.from('programs').update({ next_rotation_index: e.rotation.to })
      .eq('id', rows.programs.id).eq('next_rotation_index', e.rotation.from);
    if (moved.error) throw moved.error;
  }
}
