/**
 * WRK-23 / WRK-24 – training calendar: program week/day → concrete dates, with the user's
 * per-date changes and fixed weekly sports applied.
 *
 * Model: the plan is a queue of sessions laid on "training slots" (dates that have a session).
 * - weekday mode: slot = programs.started_on + (week_no − 1) × 7 days, on day_of_week (the same
 *   week arithmetic as the Train tab); after the last week, extra slots on the last week's
 *   weekdays take sessions pushed past the end;
 * - rotation mode (WRK-15): only the future is projected – today if a session is due, then the
 *   default weekdays for days_per_week – with sessions in A → B → C order from the pointer.
 *
 * Per-date actions (applied in date order):
 * - replace – the slot and its session are removed (the sport counts as the session);
 * - shift   – the slot is removed, the session and all later ones flow one slot later;
 * - move    – the session is pinned to `toDate`; if that date had a session it flows on;
 * - swap    – the sessions on the two dates trade places;
 * - lighter – the session stays, flagged lighter; keep – nothing changes;
 * - instead – WRK-36 "skip it this week": the session planned on the date is dropped (not shifted,
 *   not queued), and a copy of the program session `replacementSessionId` is done that day. The
 *   replacement keeps its own day too (Push today → Pull today, Pull still on its day, no Push this
 *   week). Rotation programs: the same, on the projected slot (the later A → B → C order stays).
 * Nothing is lost except with `replace` and `instead`. These are our own scheduling rules.
 */
import { addDays, diffDays, isoWeekday } from '../coach/localDate';
import { defaultWeekdays } from './schedule';
import type { BodyFocus, SessionHandling, SportIntensity } from './sports';
import type { ScheduleMode } from './types';

export type OverrideKind = 'moved' | 'skipped' | 'sport' | 'rest' | 'swap';
export type OverrideAction = SessionHandling | 'move' | 'swap' | 'instead';

export interface CalendarSession {
  id: string;
  name: string;
  weekNo: number;
  /** 1 = Monday … 7 = Sunday (weekday mode). */
  dayOfWeek: number | null;
  rotationIndex: number | null;
  isDeload: boolean;
  focus: BodyFocus;
}

export interface CalendarProgram {
  startedOn: string;
  totalWeeks: number;
  scheduleMode: ScheduleMode;
  daysPerWeek: number;
  nextRotationIndex: number;
  sessions: readonly CalendarSession[];
}

export interface CalendarOverride {
  id: string;
  localDate: string;
  kind: OverrideKind;
  action: OverrideAction;
  toDate: string | null;
  sport: string | null;
  minutes: number | null;
  intensity: SportIntensity | null;
  batchId: string | null;
  note: string | null;
  /** `instead`: the program session done on this date in place of the planned one. */
  replacementSessionId: string | null;
  /** Session that was on the date when the change was saved (display only, the layout does not read it). */
  plannedSessionId?: string | null;
}

export interface RecurringActivity {
  id: string;
  /** 1 = Monday … 7 = Sunday. */
  weekday: number;
  sport: string;
  minutes: number;
  intensity: SportIntensity;
  action: SessionHandling;
  startsOn: string;
  endsOn: string | null;
}

export interface DoneWorkout {
  id: string;
  localDate: string;
  plannedSessionId: string | null;
  /** Logged sets; picks the workout a day shows when it has several (unknown = 0). */
  sets?: number;
}

export interface DayActivity {
  sport: string;
  minutes: number | null;
  intensity: SportIntensity | null;
  source: 'override' | 'recurring';
  recurringId: string | null;
}

export type CalendarStatus = 'done' | 'missed' | 'today' | 'upcoming' | 'rest' | 'none';

export interface CalendarDay {
  date: string;
  /** Program week of the date (1-based), null outside the program. */
  weekNo: number | null;
  inProgram: boolean;
  /** Session after changes. */
  session: CalendarSession | null;
  /** Session the plan had before any change. */
  baseSession: CalendarSession | null;
  lighter: boolean;
  activities: DayActivity[];
  /** The user's change saved for this date. */
  override: CalendarOverride | null;
  /** The fixed weekly sport that applied to this date (no own override). */
  recurring: RecurringActivity | null;
  /** Something differs from the plan (own override, or another session than planned). */
  changed: boolean;
  /** Marked as changed on the calendar: own override, or a session moved / swapped onto it. */
  marked: boolean;
  status: CalendarStatus;
  /** Completed workout logged that day. */
  doneWorkoutId: string | null;
}

export interface CalendarInput {
  program: CalendarProgram | null;
  from: string;
  to: string;
  today: string;
  done: readonly DoneWorkout[];
  overrides: readonly CalendarOverride[];
  recurring: readonly RecurringActivity[];
  /** Rotation mode: whether a session is due today (Train tab's planToday). */
  rotationTodayDue?: boolean;
}

/** Last day of the program (started_on + total_weeks × 7 − 1). */
export function programEnd(program: Pick<CalendarProgram, 'startedOn' | 'totalWeeks'>): string {
  return addDays(program.startedOn, Math.max(1, program.totalWeeks) * 7 - 1);
}

/** 1-based program week of `date`, null before the start or after the end. */
export function programWeekOf(program: Pick<CalendarProgram, 'startedOn' | 'totalWeeks'>, date: string): number | null {
  const d = diffDays(program.startedOn, date);
  if (d < 0) return null;
  const week = Math.floor(d / 7) + 1;
  return week > Math.max(1, program.totalWeeks) ? null : week;
}

function clampWeek(program: CalendarProgram, date: string): number {
  const d = Math.max(0, diffDays(program.startedOn, date));
  return Math.min(Math.max(1, program.totalWeeks), Math.floor(d / 7) + 1);
}

/** Dates `from` … `to` inclusive. */
function datesFrom(from: string, to: string): string[] {
  const n = diffDays(from, to);
  return Array.from({ length: Math.max(0, n + 1) }, (_, i) => addDays(from, i));
}

/** Recurring rule that applies on `date` (first match). */
export function recurringOn(recurring: readonly RecurringActivity[], date: string): RecurringActivity | null {
  const dow = isoWeekday(date);
  return (
    recurring.find((r) => r.weekday === dow && date >= r.startsOn && (r.endsOn === null || date <= r.endsOn)) ?? null
  );
}

interface Op {
  date: string;
  action: OverrideAction;
  toDate: string | null;
  replacementSessionId: string | null;
}

/** Effective per-date operations: own overrides, else the recurring rule of that weekday. */
function effectiveOps(input: CalendarInput, from: string, horizon: string): Op[] {
  const byDate = new Map(input.overrides.map((o) => [o.localDate, o] as const));
  const ops: Op[] = input.overrides.map((o) => ({
    date: o.localDate,
    action: o.action,
    toDate: o.toDate,
    replacementSessionId: o.replacementSessionId ?? null,
  }));
  if (input.recurring.length > 0) {
    for (const date of datesFrom(from, horizon)) {
      if (byDate.has(date)) continue;
      const r = recurringOn(input.recurring, date);
      if (r && r.action !== 'keep') ops.push({ date, action: r.action, toDate: null, replacementSessionId: null });
    }
  }
  return ops.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

interface Laid {
  sessions: Map<string, CalendarSession>;
  base: Map<string, CalendarSession>;
  lighter: Set<string>;
  /** Dates a session was moved or swapped onto. */
  movedHere: Set<string>;
}

const emptyLaid = (): Laid => ({ sessions: new Map(), base: new Map(), lighter: new Set(), movedHere: new Set() });

/** The program session to do on `date` for an `instead` change; null = unknown id. */
type Replacement = (sessionId: string, date: string) => CalendarSession | null;

function lay(slotDates: string[], seq: CalendarSession[], ops: readonly Op[], replacement: Replacement): Laid {
  const base = new Map<string, CalendarSession>();
  slotDates.forEach((d, i) => {
    const s = seq[i];
    if (s) base.set(d, s);
  });
  const slots = [...slotDates];
  const queue = [...seq];
  const pinned = new Map<string, CalendarSession>();
  const lighter = new Set<string>();
  const movedHere = new Set<string>();
  const placePinned = (date: string, s: CalendarSession) => {
    const k = slots.indexOf(date);
    if (k >= 0) slots.splice(k, 1);
    pinned.set(date, s);
    movedHere.add(date);
  };
  for (const op of ops) {
    if (op.action === 'lighter') {
      lighter.add(op.date);
      continue;
    }
    if (op.action === 'keep') continue;
    if (op.action === 'swap') {
      if (!op.toDate) continue;
      const a = slots.indexOf(op.date);
      const b = slots.indexOf(op.toDate);
      const qa = queue[a];
      const qb = queue[b];
      if (a >= 0 && b >= 0 && qa && qb) {
        queue[a] = qb;
        queue[b] = qa;
        movedHere.add(op.date).add(op.toDate);
      }
      continue;
    }
    if (op.action === 'instead') {
      const copy = op.replacementSessionId ? replacement(op.replacementSessionId, op.date) : null;
      // An unknown session (deleted, other program): keep the plan rather than lose the day.
      if (!copy) continue;
      if (pinned.has(op.date)) {
        pinned.delete(op.date);
      } else {
        const k = slots.indexOf(op.date);
        if (k >= 0) {
          slots.splice(k, 1);
          queue.splice(k, 1);
        }
      }
      // A copy: the queue is untouched, so the replacement session still has its own day.
      placePinned(op.date, copy);
      continue;
    }
    const pin = pinned.get(op.date);
    if (pin) {
      // A session already moved onto this date: changes to the day apply to it.
      pinned.delete(op.date);
      movedHere.delete(op.date);
      if (op.action === 'shift') queue.splice(insertAt(slots, op.date), 0, pin);
      else if (op.action === 'move' && op.toDate) placePinned(op.toDate, pin);
      continue;
    }
    const k = slots.indexOf(op.date);
    if (k < 0) continue;
    if (op.action === 'shift') {
      slots.splice(k, 1);
    } else if (op.action === 'replace') {
      slots.splice(k, 1);
      queue.splice(k, 1);
    } else if (op.action === 'move' && op.toDate) {
      slots.splice(k, 1);
      const [moved] = queue.splice(k, 1);
      if (moved) placePinned(op.toDate, moved);
    }
  }
  const sessions = new Map<string, CalendarSession>();
  slots.forEach((d, i) => {
    const s = queue[i];
    if (s) sessions.set(d, s);
  });
  for (const [d, s] of pinned) sessions.set(d, s);
  return { sessions, base, lighter, movedHere };
}

/** Index of the first slot after `date` (where a session put back on `date` re-enters the queue). */
function insertAt(slots: readonly string[], date: string): number {
  const k = slots.findIndex((d) => d > date);
  return k < 0 ? slots.length : k;
}

function weekdayLayout(program: CalendarProgram, horizon: string, ops: readonly Op[]): Laid {
  const end = programEnd(program);
  const slotDates: string[] = [];
  const seq: CalendarSession[] = [];
  for (const date of datesFrom(program.startedOn, end)) {
    const week = programWeekOf(program, date);
    const dow = isoWeekday(date);
    const s = program.sessions.find((x) => x.weekNo === week && x.dayOfWeek === dow);
    if (s) {
      slotDates.push(date);
      seq.push(s);
    }
  }
  // Overflow slots after the end on the last week's weekdays, for sessions pushed past it.
  const lastWeek = Math.max(1, program.totalWeeks);
  const tailDays = new Set(program.sessions.filter((s) => s.weekNo === lastWeek && s.dayOfWeek !== null).map((s) => s.dayOfWeek));
  if (tailDays.size > 0) {
    const tailEnd = addDays(horizon > end ? horizon : end, 7 * 8);
    for (const date of datesFrom(addDays(end, 1), tailEnd)) {
      if (tailDays.has(isoWeekday(date))) slotDates.push(date);
    }
  }
  // The same session in the date's week (deload weeks keep their own copy). A first week that still
  // follows the previous program (WRK-40) has other sessions on those weekdays: keep the picked one.
  const replacement: Replacement = (id, date) => {
    const s = program.sessions.find((x) => x.id === id);
    if (!s) return null;
    const week = clampWeek(program, date);
    return (
      program.sessions.find(
        (x) => x.weekNo === week && x.dayOfWeek !== null && x.dayOfWeek === s.dayOfWeek && x.rotationIndex === s.rotationIndex
      ) ?? s
    );
  };
  return lay(slotDates, seq, ops, replacement);
}

function rotationLayout(program: CalendarProgram, input: CalendarInput, horizon: string, ops: readonly Op[]): Laid {
  const indexes = [...new Set(program.sessions.map((s) => s.rotationIndex).filter((x): x is number => x !== null))].sort(
    (a, b) => a - b
  );
  if (indexes.length === 0) return emptyLaid();
  const days = new Set(defaultWeekdays(program.daysPerWeek));
  const doneToday = input.done.some((d) => d.localDate === input.today);
  const slotDates: string[] = [];
  if (input.rotationTodayDue && !doneToday) slotDates.push(input.today);
  for (const date of datesFrom(addDays(input.today, 1), addDays(horizon, 7 * 4))) {
    if (days.has(isoWeekday(date))) slotDates.push(date);
  }
  const start = Math.max(0, indexes.indexOf(program.nextRotationIndex));
  // Placeholder sessions carry the rotation index; the week's own session is looked up per date.
  const seq = slotDates.map((_, i) => {
    const idx = indexes[(start + i) % indexes.length]!;
    return program.sessions.find((s) => s.rotationIndex === idx)!;
  });
  const futureOps = ops.filter((o) => o.date >= input.today);
  // The remap below picks the week's own session for the replacement's rotation index.
  const laid = lay(slotDates, seq, futureOps, (id) => program.sessions.find((x) => x.id === id) ?? null);
  const forDate = (date: string, s: CalendarSession) => {
    const week = clampWeek(program, date);
    return program.sessions.find((x) => x.rotationIndex === s.rotationIndex && x.weekNo === week) ?? s;
  };
  const remap = (m: Map<string, CalendarSession>) => new Map([...m].map(([d, s]) => [d, forDate(d, s)] as const));
  return { ...laid, sessions: remap(laid.sessions), base: remap(laid.base) };
}

/**
 * Days `from` … `to` with the session after changes, the plan's own session, sports and status.
 */
export function resolveCalendar(input: CalendarInput): CalendarDay[] {
  const { program, today } = input;
  const overrideByDate = new Map(input.overrides.map((o) => [o.localDate, o] as const));
  const lastOp = input.overrides.reduce(
    (max, o) => [o.localDate, o.toDate ?? o.localDate].reduce((m, d) => (d > m ? d : m), max),
    input.to
  );
  const horizon = addDays(lastOp > input.to ? lastOp : input.to, 7);
  let laid = emptyLaid();
  if (program && program.sessions.length > 0) {
    const opsFrom = program.startedOn < input.from ? program.startedOn : input.from;
    const ops = effectiveOps(input, opsFrom, horizon);
    laid =
      program.scheduleMode === 'rotation' ? rotationLayout(program, input, horizon, ops) : weekdayLayout(program, horizon, ops);
  }
  const doneByDate = new Map<string, DoneWorkout>();
  // A day with several workouts shows the one with the most sets, so an empty one never hides it.
  for (const d of input.done) {
    const kept = doneByDate.get(d.localDate);
    if (!kept || (d.sets ?? 0) > (kept.sets ?? 0)) doneByDate.set(d.localDate, d);
  }

  return datesFrom(input.from, input.to).map((date): CalendarDay => {
    const weekNo = program ? programWeekOf(program, date) : null;
    const override = overrideByDate.get(date) ?? null;
    const recurring = override ? null : recurringOn(input.recurring, date);
    const session = laid.sessions.get(date) ?? null;
    const baseSession = laid.base.get(date) ?? null;
    const activities: DayActivity[] = [];
    if (override?.sport) {
      activities.push({
        sport: override.sport,
        minutes: override.minutes,
        intensity: override.intensity,
        source: 'override',
        recurringId: null,
      });
    } else if (recurring) {
      activities.push({
        sport: recurring.sport,
        minutes: recurring.minutes,
        intensity: recurring.intensity,
        source: 'recurring',
        recurringId: recurring.id,
      });
    }
    const done = doneByDate.get(date) ?? null;
    const lighter = !!session && laid.lighter.has(date);
    const changed = override !== null || (session?.id ?? null) !== (baseSession?.id ?? null);
    const inProgram = weekNo !== null || session !== null;
    // Today with no plan and nothing on it is outside the plan like any other day, not a rest day.
    const outside = !inProgram && activities.length === 0 && override === null;
    const status: CalendarStatus = done
      ? 'done'
      : date === today && !outside
        ? 'today'
        : date > today
          ? session
            ? 'upcoming'
            : inProgram
              ? 'rest'
              : 'none'
          : session && program?.scheduleMode !== 'rotation'
            ? 'missed'
            : inProgram
              ? 'rest'
              : 'none';
    return {
      date,
      weekNo,
      inProgram,
      session,
      baseSession,
      lighter,
      activities,
      override,
      recurring,
      changed,
      marked: override !== null || laid.movedHere.has(date),
      status,
      doneWorkoutId: done?.id ?? null,
    };
  });
}

/** Monday-first month grid: whole weeks covering the month of `date` (35 or 42 dates). */
export function monthGrid(date: string): string[] {
  const first = `${date.slice(0, 8)}01`;
  const start = addDays(first, 1 - isoWeekday(first));
  const [y, m] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const last = addDays(nextMonth, -1);
  const end = addDays(last, 7 - isoWeekday(last));
  return datesFrom(start, end);
}

/** First day of the month `delta` months from `date`'s month. */
export function addMonths(date: string, delta: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + delta;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}-01`;
}

export interface MonthSummary {
  /** Gym sessions done / planned (done + missed + upcoming) in the month. */
  done: number;
  total: number;
  sport: number;
  missed: number;
}

export function summarizeMonth(days: readonly CalendarDay[], month: string): MonthSummary {
  const key = month.slice(0, 7);
  const out: MonthSummary = { done: 0, total: 0, sport: 0, missed: 0 };
  for (const d of days) {
    if (d.date.slice(0, 7) !== key) continue;
    if (d.activities.some((a) => a.sport !== 'mobility')) out.sport += 1;
    if (d.status === 'done') {
      out.done += 1;
      out.total += 1;
    } else if (d.session) {
      out.total += 1;
      if (d.status === 'missed') out.missed += 1;
    }
  }
  return out;
}

/** Training dates (with a session) in `[from, from + days)`. */
export function sessionDatesIn(days: readonly CalendarDay[], from: string, count: number): string[] {
  const end = addDays(from, count - 1);
  return days.filter((d) => d.date >= from && d.date <= end && d.session && d.status !== 'done').map((d) => d.date);
}

/** Free days (no session, not done) after `date` within `count` days – targets for "move". */
export function freeDaysAfter(days: readonly CalendarDay[], date: string, count = 7): string[] {
  const end = addDays(date, count);
  return days.filter((d) => d.date > date && d.date <= end && !d.session && d.status !== 'done').map((d) => d.date);
}

/** Next date after `date` whose session differs from the one on `date` (swap target). */
export function nextOtherSessionDates(days: readonly CalendarDay[], date: string, count = 7): CalendarDay[] {
  const here = days.find((d) => d.date === date)?.session ?? null;
  const end = addDays(date, count);
  const seen = new Set<string>();
  const out: CalendarDay[] = [];
  for (const d of days) {
    if (d.date <= date || d.date > end || !d.session || d.status === 'done') continue;
    if (here && (d.session.id === here.id || d.session.name === here.name)) continue;
    if (seen.has(d.session.name)) continue;
    seen.add(d.session.name);
    out.push(d);
  }
  return out;
}
