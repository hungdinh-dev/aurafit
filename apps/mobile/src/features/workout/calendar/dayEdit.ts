/**
 * Đổi buổi một ngày (WRK-33, screen L1d): pick another split for a day (Legs → Upper), rest, or cardio.
 * Pure – unit tested in `__tests__/dayEdit.test.ts`. A split the week already has elsewhere is
 * traded with that day (`swap`), or moved onto a rest day (`move`), so every muscle keeps its 2×/week.
 * A split with no open day left this week (trained, missed or skipped) can be picked too: a copy of the
 * program's session, and the day's own session goes to the next free day (`placeSession`).
 * "Mọi Thứ …" changes the program's weekday instead of one date (weekday programs only).
 * Calendar date logic stays in `@aurafit/core` (resolveCalendar); this builds the rows it reads.
 */
import { time, workout } from '@aurafit/core';

import type { ActiveProgram } from '../api';
import { programWeek } from '../plan';
import type { SplitTag } from '../split';
import type { OverrideDraft } from './model';
import { isOpenDay, programSessions, weekHistory, type ProgramWeek, type WantedWeek } from './placeSession';

export type DayEditPick = SplitTag | 'rest' | 'cardio';
export type DayEditScope = 'once' | 'always';

export interface DayEditOption {
  pick: DayEditPick;
  /** Date whose session is traded / moved here (splits only). */
  target: string | null;
  /** The program's session to copy here when no open day of the week has the split. */
  session: workout.CalendarSession | null;
  /** The program has no such session to give (or it is a rotation program). */
  disabled: boolean;
}

/** Order of the split choices (only those the program has are offered). */
const SPLIT_ORDER: readonly SplitTag[] = workout.PERSONAL_SPLITS;

/** The split of the day's session, else 'rest'. */
export function currentPick(day: workout.CalendarDay | null, tagOf: (id: string) => SplitTag | null): DayEditPick {
  return day?.session ? (tagOf(day.session.id) ?? 'rest') : 'rest';
}

/**
 * Choices for `date`: each split of the program (nearest open day of the same week that has it, later
 * days first on a tie), else the program's own session of it (one missed this week first), then cardio
 * and rest. Rotation programs have no fixed days: splits disabled.
 */
export function dayEditOptions(input: {
  date: string;
  today: string;
  /** Resolved days of the week holding `date` (Monday … Sunday). */
  week: readonly workout.CalendarDay[];
  /** Split of every planned session of the program. */
  tags: readonly SplitTag[];
  tagOf: (sessionId: string) => SplitTag | null;
  rotation: boolean;
  /** All sessions of the program and the edited week in it. */
  program?: ProgramWeek | null;
}): DayEditOption[] {
  const day = input.week.find((d) => d.date === input.date) ?? null;
  const current = currentPick(day, input.tagOf);
  const splits = SPLIT_ORDER.filter((s) => input.tags.includes(s));
  const fromProgram = input.program && !input.rotation ? programSessions(input.program) : [];
  const copyOf = (pick: SplitTag) => {
    const own = fromProgram.filter((s) => input.tagOf(s.id) === pick);
    return own.find((s) => weekHistory(input.week, s)?.status === 'missed') ?? own.find((s) => !weekHistory(input.week, s)) ?? own[0] ?? null;
  };
  const options: DayEditOption[] = splits.map((pick) => {
    if (pick === current) return { pick, target: null, session: null, disabled: false };
    if (input.rotation) return { pick, target: null, session: null, disabled: true };
    const candidates = input.week
      .filter((d) => d.date !== input.date && d.session && input.tagOf(d.session.id) === pick && isOpenDay(d, input.today))
      .sort((a, b) => {
        const da = Math.abs(time.diffDays(input.date, a.date));
        const db = Math.abs(time.diffDays(input.date, b.date));
        return da - db || (a.date < b.date ? 1 : -1);
      });
    const target = candidates[0]?.date ?? null;
    const session = target ? null : copyOf(pick);
    return { pick, target, session, disabled: !target && !session };
  });
  return [
    ...options,
    { pick: 'cardio', target: null, session: null, disabled: false },
    { pick: 'rest', target: null, session: null, disabled: false },
  ];
}

/**
 * Override rows for a one-date change. Same pick → nothing; rest → the session flows to the next
 * training day (`shift`); a split → trade with `target` (`swap`), or move it here on a rest day.
 * Cardio is not saved here: it opens the sport flow (screen 69) with the day.
 */
export function dayEditDrafts(input: {
  date: string;
  pick: DayEditPick;
  current: DayEditPick;
  target: string | null;
  /** The day's session was put there by a change (`isPlaced`): it has no slot of its own to shift from. */
  placed?: boolean;
}): OverrideDraft[] {
  const row = (localDate: string, kind: workout.OverrideKind, action: workout.OverrideAction, toDate: string | null = null): OverrideDraft => ({
    localDate,
    kind,
    action,
    toDate,
    sport: null,
    minutes: null,
    intensity: null,
  });
  if (input.pick === input.current || input.pick === 'cardio') return [];
  if (input.pick === 'rest') {
    if (input.current === 'rest') return [];
    return [input.placed ? row(input.date, 'skipped', 'replace') : row(input.date, 'rest', 'shift')];
  }
  if (!input.target) return [];
  return input.current === 'rest'
    ? [row(input.target, 'moved', 'move', input.date)]
    : [row(input.date, 'swap', 'swap', input.target)];
}

/** The two days of a trade or a move, as the note says it (`settleDrafts` checks the rows against it). */
export function dayEditWant(input: { date: string; target: string | null; week: readonly workout.CalendarDay[] }): WantedWeek {
  const on = (date: string) => input.week.find((d) => d.date === date)?.session ?? null;
  return input.target
    ? new Map([
        [input.date, on(input.target)],
        [input.target, on(input.date)],
      ])
    : new Map();
}

/** "Mọi Thứ …" is possible: a weekday program and a split traded or moved from another weekday. */
export function canApplyAlways(program: ActiveProgram | null, pick: DayEditPick, target: string | null): boolean {
  return !!program && program.scheduleMode === 'weekday' && pick !== 'rest' && pick !== 'cardio' && !!target;
}

/**
 * Weekday changes for "Mọi Thứ …" from the current program week on: the two weekdays trade their
 * sessions, or (the edited day is a rest day) the target's sessions move to the edited weekday.
 */
export function weekdayChanges(
  program: ActiveProgram,
  date: string,
  target: string,
  today: string
): { id: string; dayOfWeek: number }[] {
  const week = programWeek(program.startedOn, today, program.totalWeeks);
  const a = time.isoWeekday(date);
  const b = time.isoWeekday(target);
  if (a === b) return [];
  return program.sessions
    .filter((s) => s.weekNo >= week && (s.dayOfWeek === a || s.dayOfWeek === b))
    .map((s) => ({ id: s.id, dayOfWeek: s.dayOfWeek === a ? b : a }));
}
