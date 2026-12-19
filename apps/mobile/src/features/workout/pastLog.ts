/**
 * WRK-26 · Ghi bù buổi tập đã qua, sửa ngày giờ, hỏi khi bắt đầu sau 0 giờ.
 * Pure date/time logic for the past-workout form, the "Sửa thời gian" screen and the midnight
 * prompt: default day before the 03:00 cutoff, start/end of a session from date + start + duration,
 * the 30-day / no-future limits, spreading or moving set times inside the session window and the
 * overlap with other sessions of that day. Unit tested in `__tests__/pastLog.test.ts`.
 */
import { time, type workout } from '@aurafit/core';

const MIN_MS = 60_000;

/** Back-dating / editing reaches this many days before today (PO decision 13/12/2026). */
export const PAST_LOG_MAX_DAYS = 30;
/** Allowed session length in minutes. */
export const PAST_LOG_MIN_DURATION = 1;
export const PAST_LOG_MAX_DURATION = 300;
/** Default duration of a logged session and the start used for a past day without a better hint. */
export const PAST_LOG_DEFAULT_DURATION = 60;
export const PAST_LOG_DEFAULT_START_MIN = 18 * 60;
/** Start-time step of the form steppers (minutes). */
export const PAST_LOG_START_STEP = 15;
/** Moving a session by more than this many minutes marks it "logged later". */
export const LOGGED_LATER_SHIFT_MIN = 15;

/** Local minutes after midnight before which the day still belongs to yesterday (00:00–02:59). */
export const CUTOFF_MIN = time.CLOSE_DAY_HOUR * 60;

/** True between local 00:00 and 02:59: a session started now may well belong to yesterday. */
export function isBeforeCutoff(now: time.Instant, timeZone: string): boolean {
  return time.localMinutesOfDay(now, timeZone) < CUTOFF_MIN;
}

/** Day the past-workout form opens on: yesterday before 03:00, otherwise today. */
export function defaultLogDate(now: time.Instant, timeZone: string): time.LocalDate {
  const today = time.localDate(now, timeZone);
  return isBeforeCutoff(now, timeZone) ? time.addDays(today, -1) : today;
}

/** Oldest day that can still be logged or moved to. */
export function oldestLogDate(today: time.LocalDate): time.LocalDate {
  return time.addDays(today, -PAST_LOG_MAX_DAYS);
}

/** Days offered by the date picker, newest first: today, yesterday … today − 30. */
export function pickableDates(today: time.LocalDate): time.LocalDate[] {
  return Array.from({ length: PAST_LOG_MAX_DAYS + 1 }, (_, i) => time.addDays(today, -i));
}

/**
 * Default start (minutes after midnight) for a session on `date`: today, a start that ends the
 * session now (rounded down to the 15-minute step); an earlier day, 18:00.
 */
export function defaultStartMin(date: time.LocalDate, today: time.LocalDate, nowMin: number, durationMin: number): number {
  if (date !== today) return PAST_LOG_DEFAULT_START_MIN;
  const start = Math.max(0, nowMin - Math.max(0, durationMin));
  return Math.floor(start / PAST_LOG_START_STEP) * PAST_LOG_START_STEP;
}

/** End clock of a session: minutes after midnight (0–1439) and whether it ends the next day. */
export function endClock(startMin: number, durationMin: number): { min: number; nextDay: boolean } {
  const total = startMin + Math.max(0, durationMin);
  return { min: ((total % time.MINUTES_PER_DAY) + time.MINUTES_PER_DAY) % time.MINUTES_PER_DAY, nextDay: total >= time.MINUTES_PER_DAY };
}

export interface SessionWindow {
  startedAt: string;
  endedAt: string;
}

/** UTC start / end of a session on local `date` starting at `startMin` for `durationMin` minutes. */
export function sessionWindow(date: time.LocalDate, startMin: number, durationMin: number, timeZone: string): SessionWindow {
  const start = time.zonedTimeToUtc(date, startMin, timeZone);
  return {
    startedAt: start.toISOString(),
    endedAt: new Date(start.getTime() + Math.max(0, durationMin) * MIN_MS).toISOString(),
  };
}

/** Whole minutes between start and end (never negative). */
export function windowMinutes(w: SessionWindow): number {
  return Math.max(0, Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / MIN_MS));
}

export type PastLogError = 'duration' | 'too_old' | 'future';

/**
 * Why a session on `date` from `startMin` for `durationMin` cannot be saved, or null: duration
 * outside 1–300 min, a day older than 30 days, or a session that would end after `now`.
 */
export function validatePastLog(
  input: { date: time.LocalDate; startMin: number; durationMin: number },
  now: time.Instant,
  timeZone: string,
): PastLogError | null {
  const { date, startMin, durationMin } = input;
  if (!Number.isFinite(durationMin) || durationMin < PAST_LOG_MIN_DURATION || durationMin > PAST_LOG_MAX_DURATION) {
    return 'duration';
  }
  const today = time.localDate(now, timeZone);
  if (time.compareDates(date, oldestLogDate(today)) < 0) return 'too_old';
  if (time.compareDates(date, today) > 0) return 'future';
  const w = sessionWindow(date, startMin, durationMin, timeZone);
  // One minute of slack: "ends now" must stay valid while the form is open.
  if (Date.parse(w.endedAt) > time.toDate(now).getTime() + MIN_MS) return 'future';
  return null;
}

/**
 * Completion times for `count` sets logged after the fact: evenly spread inside the session,
 * the last one on the end time (stats and recovery then keep every set inside the session).
 */
export function spreadSetTimes(w: SessionWindow, count: number): string[] {
  if (count <= 0) return [];
  const start = Date.parse(w.startedAt);
  const span = Math.max(0, Date.parse(w.endedAt) - start);
  return Array.from({ length: count }, (_, i) => new Date(start + Math.round((span * (i + 1)) / count)).toISOString());
}

/**
 * Moves a set's completion time from the old session window to the new one. Same length: a plain
 * shift by the start delta. Different length: the set keeps its relative place in the session.
 * The result always lies inside the new window.
 */
export function remapSetTime(completedAt: string, from: SessionWindow, to: SessionWindow): string {
  const oldStart = Date.parse(from.startedAt);
  const oldSpan = Date.parse(from.endedAt) - oldStart;
  const newStart = Date.parse(to.startedAt);
  const newEnd = Date.parse(to.endedAt);
  const newSpan = newEnd - newStart;
  const at = Date.parse(completedAt);
  const offset = at - oldStart;
  const moved = oldSpan > 0 && oldSpan !== newSpan ? newStart + Math.round((offset * newSpan) / oldSpan) : newStart + offset;
  return new Date(Math.min(newEnd, Math.max(newStart, moved))).toISOString();
}

/** Minutes the session start moved by (signed). */
export function shiftMinutes(from: SessionWindow, to: SessionWindow): number {
  return Math.round((Date.parse(to.startedAt) - Date.parse(from.startedAt)) / MIN_MS);
}

/** An edit that moves the start by more than 15 minutes turns the "Ghi bù" label on. */
export function becomesLoggedLater(from: SessionWindow, to: SessionWindow): boolean {
  return Math.abs(shiftMinutes(from, to)) > LOGGED_LATER_SHIFT_MIN;
}

export interface OtherSession extends SessionWindow {
  id: string;
}

/** Longest overlap (minutes) of `w` with another session, and that session; null when none. */
export function overlapWith<T extends OtherSession>(w: SessionWindow, others: readonly T[]): { minutes: number; session: T } | null {
  const start = Date.parse(w.startedAt);
  const end = Date.parse(w.endedAt);
  let best: { minutes: number; session: T } | null = null;
  for (const o of others) {
    const ms = Math.min(end, Date.parse(o.endedAt)) - Math.max(start, Date.parse(o.startedAt));
    const minutes = Math.floor(ms / MIN_MS);
    if (minutes > 0 && (!best || minutes > best.minutes)) best = { minutes, session: o };
  }
  return best;
}

/** Start (minutes after midnight on `date`) right after `other` ends – the "start after it" fix. */
export function startAfter(other: SessionWindow, date: time.LocalDate, timeZone: string): number {
  const dayStart = time.zonedTimeToUtc(date, 0, timeZone).getTime();
  const min = Math.ceil((Date.parse(other.endedAt) - dayStart) / MIN_MS);
  return Math.min(time.MINUTES_PER_DAY - 1, Math.max(0, min));
}

/**
 * One-tap fix for a session started between 00:00 and 02:59 (likely last night's training typed in
 * late): the day before, or null when the session started at or after 03:00.
 */
export function previousDayFix(startedAt: string, timeZone: string): time.LocalDate | null {
  if (time.localMinutesOfDay(startedAt, timeZone) >= CUTOFF_MIN) return null;
  return time.addDays(time.localDate(startedAt, timeZone), -1);
}

// ---------------------------------------------------------------------------------------------
// "Điền nhanh từ": exercises and sets copied from an earlier session

export interface CopiedExercise {
  slug: string;
  sets: { loadKg: number | null; reps: number }[];
}

/**
 * Working sets of one session grouped by exercise, in the order the exercises were first trained
 * (warm-ups and sets without reps left out).
 */
export function exercisesFromSets(sets: readonly workout.SetLog[]): CopiedExercise[] {
  const sorted = [...sets].filter((s) => !s.isWarmup && (s.reps ?? 0) > 0).sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt));
  const bySlug = new Map<string, CopiedExercise>();
  for (const s of sorted) {
    const ex = bySlug.get(s.exerciseSlug) ?? { slug: s.exerciseSlug, sets: [] };
    ex.sets.push({ loadKg: s.loadKg, reps: s.reps ?? 0 });
    bySlug.set(s.exerciseSlug, ex);
  }
  return [...bySlug.values()];
}

export interface SourceSession {
  id: string;
  localDate: time.LocalDate;
  plannedSessionId: string | null;
  exercises: CopiedExercise[];
  setCount: number;
}

/**
 * Completed sessions with working sets, newest first, those of `plannedSessionId` (the plan's
 * session for the chosen day) before the others. At most `limit`.
 */
export function copySources(
  sessions: readonly { id: string; localDate: time.LocalDate; status: string; plannedSessionId: string | null }[],
  sets: readonly workout.SetLog[],
  plannedSessionId: string | null,
  limit = 3,
): SourceSession[] {
  const bySession = new Map<string, workout.SetLog[]>();
  for (const s of sets) {
    if (!s.sessionId) continue;
    const list = bySession.get(s.sessionId) ?? [];
    list.push(s);
    bySession.set(s.sessionId, list);
  }
  const out: SourceSession[] = [];
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const exercises = exercisesFromSets(bySession.get(s.id) ?? []);
    if (exercises.length === 0) continue;
    out.push({
      id: s.id,
      localDate: s.localDate,
      plannedSessionId: s.plannedSessionId,
      exercises,
      setCount: exercises.reduce((n, e) => n + e.sets.length, 0),
    });
  }
  const rank = (s: SourceSession) => (plannedSessionId && s.plannedSessionId === plannedSessionId ? 0 : 1);
  return out
    .sort((a, b) => rank(a) - rank(b) || time.compareDates(b.localDate, a.localDate))
    .slice(0, limit);
}

/** "62,5" / "62.5" / "" → number (null when empty or not a number ≥ 0). */
export function parseDecimal(text: string): number | null {
  const v = text.trim().replace(',', '.');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** A session started before `today` that is still open (forgotten "in progress"). */
export function isStaleInProgress(session: { status: string; localDate: time.LocalDate }, today: time.LocalDate): boolean {
  return session.status === 'in_progress' && time.compareDates(session.localDate, today) < 0;
}

/**
 * End time for closing a forgotten session: its last set, else its start. Without a later set the
 * start is returned as given: Postgres keeps microseconds (…20.772464) that a JS Date drops
 * (…20.772Z), and the shorter value is earlier than `started_at`, which `ended_at >= started_at`
 * refuses (the 10/12 session with no sets could be neither finished nor cancelled).
 */
export function staleEndTime(startedAt: string, setTimes: readonly string[]): string {
  const start = Date.parse(startedAt);
  const last = setTimes.reduce((m, s) => {
    const v = Date.parse(s);
    return Number.isNaN(v) ? m : Math.max(m, v);
  }, Number.NEGATIVE_INFINITY);
  if (Number.isNaN(start) || !(last > start)) return startedAt;
  return new Date(last).toISOString();
}
