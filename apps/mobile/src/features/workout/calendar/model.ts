/**
 * Training calendar (WRK-23 / WRK-24): row ↔ core mapping and the day-change plan. Pure – unit
 * tested in `__tests__/calendarModel.test.ts`. Date logic lives in `@aurafit/core` workout/calendar.
 */
import { time, workout } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';

import type { ActiveProgram, PlanSession, SessionRow } from '../api';

export type DayReason = 'sport' | 'busy' | 'sick' | 'swap';
export const DAY_REASONS: readonly DayReason[] = ['sport', 'busy', 'sick', 'swap'];

const ACTIONS: readonly workout.OverrideAction[] = ['replace', 'shift', 'lighter', 'keep', 'move', 'swap', 'instead'];
const KINDS: readonly workout.OverrideKind[] = ['moved', 'skipped', 'sport', 'rest', 'swap'];
const HANDLINGS: readonly workout.SessionHandling[] = ['replace', 'shift', 'lighter', 'keep'];

const pick = <T extends string>(list: readonly T[], value: string | null | undefined, fallback: T): T =>
  value && (list as readonly string[]).includes(value) ? (value as T) : fallback;

const intensityOf = (v: string | null | undefined): workout.SportIntensity | null =>
  v && (workout.SPORT_INTENSITIES as readonly string[]).includes(v) ? (v as workout.SportIntensity) : null;

export function toOverride(row: Tables<'training_day_overrides'>): workout.CalendarOverride {
  return {
    id: row.id,
    localDate: row.local_date,
    kind: pick(KINDS, row.kind, 'skipped'),
    action: pick(ACTIONS, row.action, 'keep'),
    toDate: row.to_date,
    replacementSessionId: row.replacement_session_id,
    plannedSessionId: row.planned_session_id,
    sport: row.sport,
    minutes: row.minutes,
    intensity: intensityOf(row.intensity),
    batchId: row.batch_id,
    note: row.note,
  };
}

export function toRecurring(row: Tables<'recurring_activities'>): workout.RecurringActivity {
  return {
    id: row.id,
    weekday: row.weekday,
    sport: row.sport,
    minutes: row.minutes,
    intensity: intensityOf(row.intensity) ?? 'moderate',
    action: pick(HANDLINGS, row.action, 'keep'),
    startsOn: row.starts_on,
    endsOn: row.ends_on,
  };
}

/** Primary muscles of a planned session. */
export function planMuscles(session: Pick<PlanSession, 'exercises'> | null | undefined): workout.MuscleCode[] {
  return session ? workout.sessionMuscles(session.exercises.map((e) => e.exerciseSlug)) : [];
}

export function toCalendarProgram(program: ActiveProgram): workout.CalendarProgram {
  return {
    startedOn: program.startedOn,
    totalWeeks: program.totalWeeks,
    scheduleMode: program.scheduleMode,
    daysPerWeek: program.daysPerWeek,
    nextRotationIndex: program.nextRotationIndex,
    sessions: program.sessions.map((s) => ({
      id: s.id,
      name: s.name,
      weekNo: s.weekNo,
      dayOfWeek: s.dayOfWeek,
      rotationIndex: s.rotationIndex,
      isDeload: s.isDeload,
      focus: workout.bodyFocus(planMuscles(s)),
    })),
  };
}

/** Exercise count, working sets and the usual minutes of a planned session. */
export function sessionTotals(session: PlanSession): { exercises: number; sets: number; minutes: number } {
  return {
    exercises: session.exercises.length,
    sets: session.exercises.reduce((n, e) => n + e.sets, 0),
    minutes: workout.estimateSessionMinutes(session.exercises),
  };
}

/** Sets logged in the workout a day shows as done; the plan may have had more. Null without one. */
export function loggedSets(
  day: Pick<workout.CalendarDay, 'doneWorkoutId'>,
  done: readonly Pick<SessionRow, 'id' | 'setCount'>[]
): number | null {
  return done.find((s) => s.id === day.doneWorkoutId)?.setCount ?? null;
}

/** What the user picked on screen 69, carried to screen 70 in the URL. */
export interface DayChangeDraft {
  date: string;
  reason: DayReason;
  sport: workout.SportCode;
  minutes: number;
  intensity: workout.SportIntensity;
  repeat: boolean;
  busyDays: number;
  sick: 'tired' | 'ill';
  /** swap: a date whose session to train instead, or 'mobility' / 'rest'. */
  swap: string;
}

export const DRAFT_DEFAULTS: Omit<DayChangeDraft, 'date'> = {
  reason: 'sport',
  sport: 'football',
  minutes: 90,
  intensity: 'moderate',
  repeat: false,
  busyDays: 1,
  sick: 'tired',
  swap: 'rest',
};

export function draftToParams(d: DayChangeDraft): Record<string, string> {
  return {
    date: d.date,
    reason: d.reason,
    sport: d.sport,
    minutes: String(d.minutes),
    intensity: d.intensity,
    repeat: d.repeat ? '1' : '0',
    busyDays: String(d.busyDays),
    sick: d.sick,
    swap: d.swap,
  };
}

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);
const int = (v: string | undefined, min: number, max: number, fallback: number) => {
  const n = v ? Number.parseInt(v, 10) : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function draftFromParams(p: Record<string, string | string[] | undefined>, today: string): DayChangeDraft {
  const rawDate = one(p.date);
  const date = rawDate && time.isValidLocalDate(rawDate) ? rawDate : today;
  const sport = one(p.sport) ?? '';
  return {
    date,
    reason: pick(DAY_REASONS, one(p.reason), DRAFT_DEFAULTS.reason),
    sport: workout.isSportCode(sport) ? sport : DRAFT_DEFAULTS.sport,
    minutes: int(one(p.minutes), 15, 240, DRAFT_DEFAULTS.minutes),
    intensity: intensityOf(one(p.intensity)) ?? DRAFT_DEFAULTS.intensity,
    repeat: one(p.repeat) === '1',
    busyDays: int(one(p.busyDays), 1, 7, DRAFT_DEFAULTS.busyDays),
    sick: one(p.sick) === 'ill' ? 'ill' : 'tired',
    swap: one(p.swap) ?? DRAFT_DEFAULTS.swap,
  };
}

/** Handling options offered on screen 70 for a reason (first = default when nothing is recommended). */
export type PlanOption = workout.SessionHandling | 'move';

export function optionsFor(draft: DayChangeDraft, opts: { hasSession: boolean; rotation: boolean }): PlanOption[] {
  if (!opts.hasSession) return ['keep'];
  // Rotation mode: a skipped session simply waits for the next day (WRK-15), so "replace" and
  // "move" are not offered – the pointer only moves when a session is done.
  const noRotation = (list: PlanOption[]) => (opts.rotation ? list.filter((o) => o !== 'replace' && o !== 'move') : list);
  switch (draft.reason) {
    case 'sport':
      return noRotation(['replace', 'shift', 'lighter', 'keep']);
    case 'busy':
      return noRotation(['shift', 'move', 'replace']);
    case 'sick':
      return draft.sick === 'tired' ? noRotation(['lighter', 'shift']) : noRotation(['shift', 'replace']);
    case 'swap':
      return ['keep'];
  }
}

/** Recommended option: the sport suggestion, else the first one offered. */
export function recommendedOption(
  draft: DayChangeDraft,
  options: readonly PlanOption[],
  suggestion: workout.HandlingSuggestion | null
): PlanOption {
  if (draft.reason === 'sport' && suggestion && options.includes(suggestion.recommended)) return suggestion.recommended;
  if (draft.reason === 'sport' && suggestion?.recommended === 'replace' && options.includes('shift')) return 'shift';
  return options[0] ?? 'keep';
}

export interface OverrideDraft {
  localDate: string;
  kind: workout.OverrideKind;
  action: workout.OverrideAction;
  toDate: string | null;
  sport: string | null;
  minutes: number | null;
  intensity: workout.SportIntensity | null;
  /** `instead` (WRK-36): the program session trained on `localDate` in place of the planned one. */
  replacementSessionId?: string | null;
}

/**
 * The per-date rows a day change saves. Busy for several days writes one row per day (same
 * batch); a recurring sport saves no row for the date – the weekly rule covers it.
 */
export function overridesFor(
  draft: DayChangeDraft,
  option: PlanOption,
  moveTo: string | null
): OverrideDraft[] {
  const row = (localDate: string, kind: workout.OverrideKind, action: workout.OverrideAction, extra: Partial<OverrideDraft> = {}) => ({
    localDate,
    kind,
    action,
    toDate: null,
    sport: null,
    minutes: null,
    intensity: null,
    ...extra,
  });
  switch (draft.reason) {
    case 'sport':
      if (draft.repeat) return [];
      return [
        row(draft.date, 'sport', option === 'move' ? 'keep' : option, {
          sport: draft.sport,
          minutes: draft.minutes,
          intensity: draft.intensity,
        }),
      ];
    case 'busy': {
      if (option === 'move' && moveTo) return [row(draft.date, 'moved', 'move', { toDate: moveTo })];
      const action: workout.OverrideAction = option === 'replace' ? 'replace' : 'shift';
      return Array.from({ length: draft.busyDays }, (_, i) => row(time.addDays(draft.date, i), 'skipped', action));
    }
    case 'sick':
      return [row(draft.date, 'rest', option === 'move' ? 'shift' : option)];
    case 'swap':
      if (draft.swap === 'rest') return [row(draft.date, 'rest', 'shift')];
      if (draft.swap === 'mobility') return [row(draft.date, 'swap', 'shift', { sport: workout.MOBILITY, minutes: 30, intensity: 'light' })];
      return [row(draft.date, 'swap', 'swap', { toDate: draft.swap })];
  }
}

/** Overrides as saved rows (preview on screen 70 before saving). */
export function previewOverrides(
  existing: readonly workout.CalendarOverride[],
  drafts: readonly OverrideDraft[]
): workout.CalendarOverride[] {
  const dates = new Set(drafts.map((d) => d.localDate));
  return [
    ...existing.filter((o) => !dates.has(o.localDate)),
    ...drafts.map((d, i) => ({ ...d, replacementSessionId: d.replacementSessionId ?? null, id: `draft-${i}`, batchId: null, note: null })),
  ];
}

/** Insert rows for `training_day_overrides`. */
export function overrideRows(
  drafts: readonly OverrideDraft[],
  ctx: { userId: string; programId: string | null; plannedSessionIds: Record<string, string | null>; batchId: string | null }
): TablesInsert<'training_day_overrides'>[] {
  return drafts.map((d) => ({
    user_id: ctx.userId,
    program_id: ctx.programId,
    local_date: d.localDate,
    kind: d.kind,
    action: d.action,
    to_date: d.toDate,
    replacement_session_id: d.replacementSessionId ?? null,
    sport: d.sport,
    minutes: d.minutes,
    intensity: d.intensity,
    planned_session_id: ctx.plannedSessionIds[d.localDate] ?? null,
    batch_id: drafts.length > 1 ? ctx.batchId : null,
  }));
}
