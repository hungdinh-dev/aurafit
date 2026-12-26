/**
 * Đổi buổi hôm nay (WRK-36, board T1f): from the Train tab's today card, train another session of
 * the program today, do cardio, or rest. Pure – unit tested in `__tests__/swapToday.test.ts`.
 * Everything is for this week only: the program's weekdays and later weeks stay as they are.
 *
 * Today has a session (Push) and the user picks another session (Pull on Tuesday):
 * - `swap`    – Push and Pull trade days (action 'swap');
 * - `instead` – Pull today, Push dropped this week, Pull still also on Tuesday (action 'instead').
 * Today has a session and the user picks rest:
 * - `move` – Push moves to the next free rest day of the week (action 'move');
 * - `drop` – Push is skipped this week (action 'replace').
 * Today is a rest day and the user picks a session: it moves here (action 'move' on its own date).
 * The program's other sessions, not ahead this week any more, can be picked too (Upper on Saturday
 * after an early Lower): a copy is trained today in place of today's session ('instead').
 * Cardio saves nothing here: it opens the sport flow (screen 69) for today.
 * Calendar date logic stays in `@aurafit/core` (resolveCalendar); this builds the rows it reads.
 */
import type { workout } from '@aurafit/core';

import type { OverrideDraft } from './model';

export type SwapPick = 'session' | 'cardio' | 'rest';
export type SwapMode = 'swap' | 'instead' | 'move' | 'drop';

export interface SwapTarget {
  /** `session:<date>`, `program:<session id>`, 'cardio' or 'rest'. */
  key: string;
  pick: SwapPick;
  /** Day of this week the session sits on; null for one taken from the program, cardio and rest. */
  date: string | null;
  session: workout.CalendarSession | null;
  /** Rotation programs have no fixed days: sessions cannot be traded. */
  disabled: boolean;
}

export interface SwapModeOption {
  mode: SwapMode;
  disabled: boolean;
}

/** A day whose session can still be changed: later this week, not trained, not missed. */
function openLater(day: workout.CalendarDay, today: string): boolean {
  return day.date > today && day.status !== 'done' && day.status !== 'missed' && !day.doneWorkoutId;
}

/**
 * One session of each kind of the program that is not in `names`, in program order. The nearest
 * copy: this week's, then a later week's, then an earlier one. A first week that still follows the
 * previous program (no rotation index, WRK-40) is left out: the user's own exercises and loads count.
 */
function programSessions(
  sessions: readonly workout.CalendarSession[],
  weekNo: number,
  names: ReadonlySet<string>
): workout.CalendarSession[] {
  const own = sessions.filter((s) => s.rotationIndex !== null);
  const rank = (s: workout.CalendarSession) => (s.weekNo >= weekNo ? s.weekNo - weekNo : 1000 + weekNo - s.weekNo);
  const byName = new Map<string, workout.CalendarSession>();
  for (const s of own.length > 0 ? own : sessions) {
    const key = nameKey(s);
    const best = byName.get(key);
    if (!names.has(key) && (!best || rank(s) < rank(best))) byName.set(key, s);
  }
  return [...byName.values()].sort((a, b) => (a.rotationIndex ?? 0) - (b.rotationIndex ?? 0) || (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0));
}

const nameKey = (s: workout.CalendarSession) => s.name.trim().toLowerCase();

/**
 * Choices for today: every other session of this week that is still ahead (in day order), the
 * program's other sessions, then cardio and rest. Rotation programs: sessions shown but disabled.
 */
export function swapTargets(input: {
  today: string;
  /** Resolved days of today's week (Monday … Sunday). */
  week: readonly workout.CalendarDay[];
  rotation: boolean;
  /** All sessions of the program and today's week in it. */
  program?: { sessions: readonly workout.CalendarSession[]; weekNo: number } | null;
}): SwapTarget[] {
  const todaySession = input.week.find((d) => d.date === input.today)?.session ?? null;
  const sessions: SwapTarget[] = input.week
    .filter((d) => d.session && openLater(d, input.today) && d.session.id !== todaySession?.id)
    .map((d) => ({ key: `session:${d.date}`, pick: 'session', date: d.date, session: d.session, disabled: input.rotation }));
  const listed = new Set([todaySession, ...sessions.map((s) => s.session)].flatMap((s) => (s ? [nameKey(s)] : [])));
  const others: SwapTarget[] =
    input.program && !input.rotation
      ? programSessions(input.program.sessions, input.program.weekNo, listed).map((session) => ({
          key: `program:${session.id}`,
          pick: 'session',
          date: null,
          session,
          disabled: false,
        }))
      : [];
  return [
    ...sessions,
    ...others,
    { key: 'cardio', pick: 'cardio', date: null, session: null, disabled: false },
    { key: 'rest', pick: 'rest', date: null, session: null, disabled: false },
  ];
}

/** First choice offered: the first session that can be picked, else cardio. */
export function defaultTarget(targets: readonly SwapTarget[], hasSession: boolean): SwapTarget | null {
  if (!hasSession) return targets.find((t) => t.pick === 'session' && !t.disabled) ?? targets.find((t) => t.pick === 'cardio') ?? null;
  return targets.find((t) => !t.disabled) ?? null;
}

/** Next rest day later this week with nothing on it (no session, no sport): where "Dời" puts the session. */
export function nextFreeDay(week: readonly workout.CalendarDay[], today: string): string | null {
  return (
    week.find((d) => d.date > today && d.status === 'rest' && !d.session && d.activities.length === 0 && !d.doneWorkoutId)?.date ??
    null
  );
}

/** How today's own session is handled for a pick (none when today is a rest day, or for cardio). */
export function swapModes(input: {
  hasSession: boolean;
  pick: SwapPick;
  freeDay: string | null;
  /** The picked session has no day of its own this week: nothing to trade with. */
  offWeek?: boolean;
}): SwapModeOption[] {
  if (!input.hasSession) return [];
  if (input.pick === 'session' && input.offWeek) return [{ mode: 'instead', disabled: false }];
  if (input.pick === 'session') {
    return [
      { mode: 'swap', disabled: false },
      { mode: 'instead', disabled: false },
    ];
  }
  if (input.pick === 'rest') {
    return [
      { mode: 'move', disabled: input.freeDay === null },
      { mode: 'drop', disabled: false },
    ];
  }
  return [];
}

/** The mode to use: the chosen one when offered and enabled, else the first enabled one. */
export function effectiveMode(options: readonly SwapModeOption[], chosen: SwapMode | null): SwapMode | null {
  const hit = options.find((o) => o.mode === chosen && !o.disabled);
  return hit ? hit.mode : (options.find((o) => !o.disabled)?.mode ?? null);
}

/** Override rows the change saves (empty: nothing to save, or cardio – it opens the sport flow). */
export function swapDrafts(input: {
  today: string;
  hasSession: boolean;
  target: SwapTarget;
  mode: SwapMode | null;
  freeDay: string | null;
}): OverrideDraft[] {
  const row = (
    localDate: string,
    kind: workout.OverrideKind,
    action: workout.OverrideAction,
    toDate: string | null = null,
    replacementSessionId: string | null = null
  ): OverrideDraft => ({ localDate, kind, action, toDate, sport: null, minutes: null, intensity: null, replacementSessionId });
  const { today, target } = input;
  if (target.disabled || target.pick === 'cardio') return [];
  if (target.pick === 'rest') {
    if (!input.hasSession) return [];
    if (input.mode === 'move') return input.freeDay ? [row(today, 'moved', 'move', input.freeDay)] : [];
    if (input.mode === 'drop') return [row(today, 'skipped', 'replace')];
    return [];
  }
  if (!target.session) return [];
  if (!target.date) return [row(today, 'swap', 'instead', null, target.session.id)];
  if (!input.hasSession) return [row(target.date, 'moved', 'move', today)];
  if (input.mode === 'swap') return [row(today, 'swap', 'swap', target.date)];
  if (input.mode === 'instead') return [row(today, 'swap', 'instead', null, target.session.id)];
  return [];
}

/** Dates whose session or sport differs between two resolutions of the same days (ringed in the preview). */
export function changedDates(before: readonly workout.CalendarDay[], after: readonly workout.CalendarDay[]): Set<string> {
  const was = new Map(before.map((d) => [d.date, d] as const));
  const out = new Set<string>();
  for (const d of after) {
    const b = was.get(d.date);
    if (!b) continue;
    if ((b.session?.id ?? null) !== (d.session?.id ?? null) || (b.activities[0]?.sport ?? null) !== (d.activities[0]?.sport ?? null)) {
      out.add(d.date);
    }
  }
  return out;
}

export type RecoveryTag = { ready: true } | { ready: false; muscle: workout.MuscleCode; pct: number };

/**
 * Recovery tag of a session (our own rule, from the core recovery model): "ready" when its least
 * recovered primary muscle is in the core 'ready' band, else that muscle and its rounded %.
 * No muscles known: ready.
 */
export function recoveryTag(
  muscles: readonly workout.MuscleCode[],
  recovery: Readonly<Record<workout.MuscleCode, Pick<workout.MuscleRecovery, 'recoveryPct' | 'band'>>>
): RecoveryTag {
  let worst: workout.MuscleCode | null = null;
  for (const m of muscles) {
    if (worst === null || recovery[m].recoveryPct < recovery[worst].recoveryPct) worst = m;
  }
  if (worst === null || recovery[worst].band === 'ready') return { ready: true };
  return { ready: false, muscle: worst, pct: Math.round(recovery[worst].recoveryPct) };
}
