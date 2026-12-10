import { z } from 'zod';

import { kv } from '@/lib/storage';

import { focusRemainingMs } from './logic';

/**
 * The running focus session (TSK-02), persisted with `kv` so a page reload or an iOS app kill
 * restores it. One session at a time; time left is always derived from the timestamps.
 */
export const FOCUS_SESSION_KEY = 'aurafit.focus-session';

/** A paused session older than this is treated as abandoned instead of restored. */
export const FOCUS_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

const schema = z.object({
  v: z.literal(1),
  /** Owner (null in the signed-out preview): another account on this device never restores it. */
  userId: z.string().nullable(),
  taskId: z.string().nullable(),
  title: z.string().nullable(),
  /** Local date the session started: its task log day. */
  day: z.string(),
  /** Timer sessions logged that day before this one, and the day's target. */
  doneBefore: z.number().int().min(0),
  target: z.number().int().min(1),
  plannedMin: z.number().positive(),
  startedAt: z.number(),
  /** Total ms paused so far (excluding an ongoing pause). */
  pausedMs: z.number().min(0),
  /** Start of the ongoing pause, if paused. */
  pausedAt: z.number().nullable(),
  /** `focus_sessions` row, once the insert returned. */
  sessionId: z.string().nullable(),
  /** Scheduled end notification (native only). */
  notificationId: z.string().nullable(),
});

export type FocusSession = z.infer<typeof schema>;

export type FocusSessionStatus = 'running' | 'paused' | 'over' | 'stale';

export type FocusKv = Pick<typeof kv, 'getString' | 'setString' | 'remove'>;

export function parseFocusSession(raw: string | null): FocusSession | null {
  if (!raw) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The stored session of `userId`, or null (none, unreadable, other account). */
export function loadFocusSession(userId: string | null, storage: FocusKv = kv): FocusSession | null {
  const session = parseFocusSession(storage.getString(FOCUS_SESSION_KEY));
  return session && session.userId === userId ? session : null;
}

export function saveFocusSession(session: FocusSession, storage: FocusKv = kv): void {
  storage.setString(FOCUS_SESSION_KEY, JSON.stringify(session));
}

export function clearFocusSession(storage: FocusKv = kv): void {
  storage.remove(FOCUS_SESSION_KEY);
}

/**
 * Adds a late async result (row id, notification id) to the stored session started at `startedAt`,
 * also when the screen is gone. Returns false when that session is no longer stored.
 */
export function updateStoredFocusSession(
  startedAt: number,
  patch: Partial<Pick<FocusSession, 'sessionId' | 'notificationId'>>,
  storage: FocusKv = kv,
): boolean {
  const stored = parseFocusSession(storage.getString(FOCUS_SESSION_KEY));
  if (!stored || stored.startedAt !== startedAt) return false;
  saveFocusSession({ ...stored, ...patch }, storage);
  return true;
}

/** The stored session to show, unless it was abandoned (`stale`). */
export function restorableFocusSession(userId: string | null, now: number, storage: FocusKv = kv): FocusSession | null {
  const session = loadFocusSession(userId, storage);
  return session && focusSessionStatus(session, now) !== 'stale' ? session : null;
}

export function focusSessionRemainingMs(session: FocusSession, now: number): number {
  return focusRemainingMs({ ...session, now });
}

/**
 * - `running` / `paused`: restore as is;
 * - `over`: time ran out while the app was gone → complete it like a timer that ends in the background;
 * - `stale`: paused for longer than FOCUS_SESSION_MAX_AGE_MS → drop it (not completed).
 */
export function focusSessionStatus(session: FocusSession, now: number): FocusSessionStatus {
  if (session.pausedAt != null) return now - session.startedAt > FOCUS_SESSION_MAX_AGE_MS ? 'stale' : 'paused';
  return focusSessionRemainingMs(session, now) <= 0 ? 'over' : 'running';
}

export function pauseFocusSession(session: FocusSession, now: number): FocusSession {
  return session.pausedAt != null ? session : { ...session, pausedAt: now, notificationId: null };
}

export function resumeFocusSession(session: FocusSession, now: number): FocusSession {
  if (session.pausedAt == null) return session;
  return { ...session, pausedMs: session.pausedMs + Math.max(0, now - session.pausedAt), pausedAt: null };
}
