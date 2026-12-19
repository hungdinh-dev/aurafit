/**
 * Lịch tập (WRK-30, screens L1–L4): the fixed exercises of each training day, edited from the
 * active program. A "slot" is a weekday (weekday programs) or a rotation session (rotation
 * programs); editing a slot changes its sessions from the current program week on. Pure helpers
 * plus the editor draft (shared with the library picker, L4) – tested in `__tests__/schedule.test.ts`.
 */
import { workout } from '@aurafit/core';
import { create } from 'zustand';

import type { ActiveProgram, PlanSession } from './api';
import { programWeek } from './plan';

export interface ScheduleSlot {
  /** "dow:1" … "dow:7" or "rot:0" …. */
  key: string;
  /** ISO weekday (weekday programs), else null. */
  dayOfWeek: number | null;
  rotationIndex: number | null;
  /** Session shown for the slot (this week's, deload weeks skipped); null = rest day. */
  session: PlanSession | null;
}

function slotKeyOf(program: ActiveProgram, s: PlanSession): string | null {
  if (program.scheduleMode === 'rotation') return s.rotationIndex === null ? null : `rot:${s.rotationIndex}`;
  return s.dayOfWeek === null ? null : `dow:${s.dayOfWeek}`;
}

/** The session that stands for a slot: this week's, else the next normal week's, else any. */
function representative(sessions: readonly PlanSession[], week: number): PlanSession | null {
  const normal = sessions.filter((s) => !s.isDeload);
  const pool = normal.length > 0 ? normal : sessions;
  return (
    pool.find((s) => s.weekNo === week) ??
    [...pool].filter((s) => s.weekNo > week).sort((a, b) => a.weekNo - b.weekNo)[0] ??
    [...pool].sort((a, b) => b.weekNo - a.weekNo)[0] ??
    null
  );
}

/** Slots of the program: 7 weekdays (rest days included) or the rotation sessions in order. */
export function scheduleSlots(program: ActiveProgram, today: string): ScheduleSlot[] {
  const week = programWeek(program.startedOn, today, program.totalWeeks);
  const bySlot = new Map<string, PlanSession[]>();
  for (const s of program.sessions) {
    const key = slotKeyOf(program, s);
    if (!key) continue;
    bySlot.set(key, [...(bySlot.get(key) ?? []), s]);
  }
  if (program.scheduleMode === 'rotation') {
    return [...bySlot.keys()]
      .map((key) => Number(key.slice(4)))
      .sort((a, b) => a - b)
      .map((rotationIndex) => ({
        key: `rot:${rotationIndex}`,
        dayOfWeek: null,
        rotationIndex,
        session: representative(bySlot.get(`rot:${rotationIndex}`) ?? [], week),
      }));
  }
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    key: `dow:${dayOfWeek}`,
    dayOfWeek,
    rotationIndex: null,
    session: representative(bySlot.get(`dow:${dayOfWeek}`) ?? [], week),
  }));
}

/** Slot of a planned session, with the session that stands for it. */
export function slotOfSession(program: ActiveProgram, sessionId: string, today: string): ScheduleSlot | null {
  const s = program.sessions.find((x) => x.id === sessionId);
  const key = s ? slotKeyOf(program, s) : null;
  return key ? (scheduleSlots(program, today).find((x) => x.key === key) ?? null) : null;
}

/** Sessions an edit of `slot` changes: the same slot from the current program week on. */
export function slotTargets(program: ActiveProgram, slot: ScheduleSlot, today: string): PlanSession[] {
  const week = programWeek(program.startedOn, today, program.totalWeeks);
  return program.sessions.filter((s) => slotKeyOf(program, s) === slot.key && s.weekNo >= week);
}

/** A library exercise added to a day: 3 sets in its default rep range, RIR 2, no load yet. */
export function newPlannedExercise(slug: string, sortOrder: number): workout.PlannedExercise {
  const ex = workout.getExercise(slug);
  return {
    exerciseSlug: slug,
    sortOrder,
    sets: 3,
    repMin: ex?.defaultRepMin ?? 8,
    repMax: ex?.defaultRepMax ?? 12,
    targetRir: 2,
    restSec: ex?.defaultRestSec ?? 90,
    targetLoadKg: null,
    backupExerciseSlug: null,
    isExtra: false,
  };
}

/** Move item `from` by `delta` places (clamped). */
export function moveItem<T>(list: readonly T[], from: number, delta: number): T[] {
  const to = Math.min(list.length - 1, Math.max(0, from + delta));
  if (to === from) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Editor draft of one slot (L2), shared with the library picker (L4). */
interface ScheduleDraftState {
  slotKey: string | null;
  exercises: workout.PlannedExercise[];
  dirty: boolean;
  start: (slotKey: string, exercises: readonly workout.PlannedExercise[]) => void;
  set: (update: (list: workout.PlannedExercise[]) => workout.PlannedExercise[]) => void;
  add: (slug: string) => void;
  clear: () => void;
}

export const useScheduleDraft = create<ScheduleDraftState>((setState) => ({
  slotKey: null,
  exercises: [],
  dirty: false,
  start: (slotKey, exercises) => setState({ slotKey, exercises: exercises.map((e) => ({ ...e })), dirty: false }),
  set: (update) => setState((s) => ({ exercises: update(s.exercises), dirty: true })),
  add: (slug) =>
    setState((s) => ({ exercises: [...s.exercises, newPlannedExercise(slug, s.exercises.length + 1)], dirty: true })),
  clear: () => setState({ slotKey: null, exercises: [], dirty: false }),
}));

/** Training weekdays of a weekday program this week (rest days left out); rotation → []. */
export function programWeekdays(program: ActiveProgram, today: string): number[] {
  if (program.scheduleMode === 'rotation') return [];
  return scheduleSlots(program, today)
    .filter((s) => s.session && s.dayOfWeek !== null)
    .map((s) => s.dayOfWeek as number);
}

/**
 * WRK-33: whether the suggested week (survey days) should be offered. `new` – no program yet;
 * `differs` – a weekday program on other days than the survey's; `same` – nothing to offer;
 * `rotation` – a rotation program has no fixed days, so no suggestion is pushed.
 */
export type SuggestionState = 'new' | 'differs' | 'same' | 'rotation';

export function suggestionState(
  program: ActiveProgram | null,
  suggestion: Pick<workout.WeekSuggestion, 'weekdays'>,
  today: string
): SuggestionState {
  if (!program) return 'new';
  if (program.scheduleMode === 'rotation') return 'rotation';
  return workout.sameWeekdays(programWeekdays(program, today), suggestion.weekdays) ? 'same' : 'differs';
}
