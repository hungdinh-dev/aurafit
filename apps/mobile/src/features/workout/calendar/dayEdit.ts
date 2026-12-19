/**
 * Đổi buổi một ngày (WRK-33, screen L1d): pick another split for a day (Legs → Upper), rest, or cardio.
 * Pure – unit tested in `__tests__/dayEdit.test.ts`. A split the week already has elsewhere is
 * traded with that day (`swap`), or moved onto a rest day (`move`), so every muscle keeps its 2×/week.
 * "Mọi Thứ …" changes the program's weekday instead of one date (weekday programs only).
 * Calendar date logic stays in `@aurafit/core` (resolveCalendar); this builds the rows it reads.
 */
import { time, workout } from '@aurafit/core';

import type { ActiveProgram } from '../api';
import { programWeek } from '../plan';
import type { SplitTag } from '../split';
import type { OverrideDraft } from './model';

export type DayEditPick = SplitTag | 'rest' | 'cardio';
export type DayEditScope = 'once' | 'always';

export interface DayEditOption {
  pick: DayEditPick;
  /** Date whose session is traded / moved here (splits only). */
  target: string | null;
  /** No other day this week can give that split (or rotation program). */
  disabled: boolean;
}

/** Order of the split choices (only those the program has are offered). */
const SPLIT_ORDER: readonly SplitTag[] = ['push', 'pull', 'legs', 'upper', 'lower', 'full'];

/** A session on this day can still be changed (not trained, not missed, not in the past). */
function open(day: workout.CalendarDay, today: string): boolean {
  return day.date >= today && day.status !== 'done' && day.status !== 'missed' && !day.doneWorkoutId;
}

/** The split of the day's session, else 'rest'. */
export function currentPick(day: workout.CalendarDay | null, tagOf: (id: string) => SplitTag | null): DayEditPick {
  return day?.session ? (tagOf(day.session.id) ?? 'rest') : 'rest';
}

/**
 * Choices for `date`: each split of the program (nearest open day of the same week that has it, later
 * days first on a tie), then cardio and rest. Rotation programs have no fixed days: splits disabled.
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
}): DayEditOption[] {
  const day = input.week.find((d) => d.date === input.date) ?? null;
  const current = currentPick(day, input.tagOf);
  const splits = SPLIT_ORDER.filter((s) => input.tags.includes(s));
  const options: DayEditOption[] = splits.map((pick) => {
    if (pick === current) return { pick, target: null, disabled: false };
    if (input.rotation) return { pick, target: null, disabled: true };
    const candidates = input.week
      .filter((d) => d.date !== input.date && d.session && input.tagOf(d.session.id) === pick && open(d, input.today))
      .sort((a, b) => {
        const da = Math.abs(time.diffDays(input.date, a.date));
        const db = Math.abs(time.diffDays(input.date, b.date));
        return da - db || (a.date < b.date ? 1 : -1);
      });
    const target = candidates[0]?.date ?? null;
    return { pick, target, disabled: target === null };
  });
  return [...options, { pick: 'cardio', target: null, disabled: false }, { pick: 'rest', target: null, disabled: false }];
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
  if (input.pick === 'rest') return input.current === 'rest' ? [] : [row(input.date, 'rest', 'shift')];
  if (!input.target) return [];
  return input.current === 'rest'
    ? [row(input.target, 'moved', 'move', input.date)]
    : [row(input.date, 'swap', 'swap', input.target)];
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
