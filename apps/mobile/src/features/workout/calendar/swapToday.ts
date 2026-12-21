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
 * Cardio saves nothing here: it opens the sport flow (screen 69) for today.
 * Calendar date logic stays in `@aurafit/core` (resolveCalendar); this builds the rows it reads.
 */
import type { workout } from '@aurafit/core';

import type { OverrideDraft } from './model';

export type SwapPick = 'session' | 'cardio' | 'rest';
export type SwapMode = 'swap' | 'instead' | 'move' | 'drop';

export interface SwapTarget {
  /** `session:<date>`, 'cardio' or 'rest'. */
  key: string;
  pick: SwapPick;
  /** Day of the week the session sits on (sessions only). */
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
 * Choices for today: every other session of this week that is still ahead (in day order), then
 * cardio and rest. Rotation programs: sessions shown but disabled.
 */
export function swapTargets(input: {
  today: string;
  /** Resolved days of today's week (Monday … Sunday). */
  week: readonly workout.CalendarDay[];
  rotation: boolean;
}): SwapTarget[] {
  const todaySession = input.week.find((d) => d.date === input.today)?.session ?? null;
  const sessions: SwapTarget[] = input.week
    .filter((d) => d.session && openLater(d, input.today) && d.session.id !== todaySession?.id)
    .map((d) => ({ key: `session:${d.date}`, pick: 'session', date: d.date, session: d.session, disabled: input.rotation }));
  return [
    ...sessions,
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
export function swapModes(input: { hasSession: boolean; pick: SwapPick; freeDay: string | null }): SwapModeOption[] {
  if (!input.hasSession) return [];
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
  if (!target.date || !target.session) return [];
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
