/**
 * WRK-26 – when does a workout end? At its last set. A session that was never ended by hand ends
 * itself once no set has been logged for `SESSION_IDLE_HOURS` (our own rule, PO 2026-12-29), so a
 * forgotten "finish" does not cost the day its training points.
 */
export const SESSION_IDLE_HOURS = 3;

const IDLE_MS = SESSION_IDLE_HOURS * 3_600_000;

/** Time of the latest set, or `null` when none has a valid time. */
function lastSet(setTimes: readonly string[]): number | null {
  const times = setTimes.map((s) => Date.parse(s)).filter((t) => !Number.isNaN(t));
  return times.length > 0 ? Math.max(...times) : null;
}

/**
 * End time of a session: its last set, else its start. Without a later set the start is returned as
 * given: Postgres keeps microseconds (…20.772464) that a JS Date drops (…20.772Z), and the shorter
 * value is earlier than `started_at`, which `ended_at >= started_at` refuses.
 */
export function sessionEndTime(startedAt: string, setTimes: readonly string[]): string {
  const start = Date.parse(startedAt);
  const last = lastSet(setTimes);
  return Number.isNaN(start) || last === null || last <= start ? startedAt : new Date(last).toISOString();
}

/**
 * How an open session ends by itself: `completed` at its last set after `SESSION_IDLE_HOURS` without
 * a new one, `cancelled` when nothing was logged in that time, `null` while it may still be going on.
 */
export function autoEndSession(input: {
  startedAt: string;
  setTimes: readonly string[];
  now: Date;
}): { status: 'completed' | 'cancelled'; endedAt: string } | null {
  const start = Date.parse(input.startedAt);
  const last = lastSet(input.setTimes);
  const lastActivity = Math.max(Number.isNaN(start) ? Number.NEGATIVE_INFINITY : start, last ?? Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(lastActivity) || input.now.getTime() - lastActivity < IDLE_MS) return null;
  return {
    status: last === null ? 'cancelled' : 'completed',
    endedAt: sessionEndTime(input.startedAt, input.setTimes),
  };
}
