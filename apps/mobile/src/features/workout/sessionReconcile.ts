/**
 * WRK-26: the server ends a session nobody ended (close-day). What this device does with its own copy
 * is decided here: the server's result and times stay, and a set it never got is not thrown away.
 */
import { workout } from '@aurafit/core';

import type { DraftSet } from './sessionLogic';
import type { ActiveSession } from './store';

/** The running session as the server has it now. */
export interface ServerSession {
  id: string;
  status: string;
  /** Times as stored: Postgres keeps microseconds. */
  startedAt: string;
  endedAt: string | null;
  sets: readonly { id?: string; completedAt: string }[];
}

export interface SessionEnd {
  status: 'completed' | 'cancelled';
  endedAt: string;
  /**
   * `device`: ended here. `server`: it had ended there, that result stays. `extended`: it had ended
   * there, but the user saved sets that came later.
   */
  by: 'device' | 'server' | 'extended';
}

export interface UnsentSet {
  /** `DraftExercise.key`. */
  key: string;
  slug: string;
  setNo: number;
  set: DraftSet;
}

type DeviceSets = Pick<ActiveSession, 'exercises'>;

export const hasUnsentSets = (device: DeviceSets): boolean =>
  device.exercises.some((e) => e.sets.some((s) => s.done && !s.logId));

/** Ticked sets the server does not have. If only its answer was lost, the row is there with the same time. */
export function unsentSets(device: DeviceSets, server: Pick<ServerSession, 'sets'>): UnsentSet[] {
  const saved = new Set(server.sets.map((s) => Date.parse(s.completedAt)));
  return device.exercises.flatMap(({ key, slug, sets }) =>
    sets.flatMap((set, i) =>
      set.done && !set.logId && !(set.completedAt && saved.has(Date.parse(set.completedAt)))
        ? [{ key, slug, setNo: i + 1, set }]
        : []
    )
  );
}

/** Ticked sets that are saved there although the answer got lost: the row each one belongs to. */
export function lostAnswers(device: DeviceSets, server: Pick<ServerSession, 'sets'>): { key: string; completedAt: string; logId: string }[] {
  const rows = new Map(server.sets.map((s) => [Date.parse(s.completedAt), s.id]));
  return device.exercises.flatMap(({ key, sets }) =>
    sets.flatMap(({ done, logId, completedAt }) => {
      const id = done && !logId && completedAt ? rows.get(Date.parse(completedAt)) : undefined;
      return id ? [{ key, completedAt: completedAt!, logId: id }] : [];
    })
  );
}

/** Where a session ends (WRK-26): at the last set the server has. */
export const lastSetEnd = ({ startedAt, sets }: ServerSession): string =>
  workout.sessionEndTime(
    startedAt,
    sets.map((s) => s.completedAt)
  );

/** A set was logged after the session had ended there: training went on. */
const wentOn = ({ endedAt, sets }: ServerSession): boolean =>
  endedAt !== null && sets.some((s) => Date.parse(s.completedAt) > Date.parse(endedAt));

const serverEnd = (server: ServerSession): SessionEnd => ({
  status: server.status === 'completed' ? 'completed' : 'cancelled',
  endedAt: server.endedAt ?? lastSetEnd(server),
  by: 'server',
});

/**
 * App start / focus. `null`: the session stays open here – it is open on the server too, or it has
 * sets only the user can finish.
 */
export function reconcileSession(device: DeviceSets, server: ServerSession): SessionEnd | null {
  if (server.status === 'in_progress' || wentOn(server) || unsentSets(device, server).length > 0) return null;
  return serverEnd(server);
}

/**
 * "Lưu" / "Huỷ" found the session no longer open on the server. That result stays, except when it is
 * this device's own earlier try whose answer got lost (same end time), or when the user saves sets
 * that came after it: sent just now, or later than its end. Then it is completed at its last set.
 * Times the user corrected in the review (`corrected`, WRK-46) count more than those of the server.
 */
export function settleEnded(
  server: ServerSession,
  asked: Pick<SessionEnd, 'status' | 'endedAt'> & { sent: number; corrected?: boolean }
): SessionEnd {
  const { status, endedAt, sent, corrected } = asked;
  if (server.status === status && server.endedAt && Date.parse(server.endedAt) === Date.parse(endedAt)) {
    return { status, endedAt, by: 'device' };
  }
  const saves =
    status === 'completed' &&
    (wentOn(server) || (server.status === 'cancelled' && sent > 0) || (server.status === 'completed' && !!corrected));
  return saves ? { status, endedAt: corrected ? endedAt : lastSetEnd(server), by: 'extended' } : serverEnd(server);
}
