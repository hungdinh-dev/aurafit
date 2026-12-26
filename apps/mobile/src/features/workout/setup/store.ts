/**
 * Draft of "Thiết lập lịch" (WRK-40), kept on the device so a half-finished setup survives leaving
 * the page. Only the user's changes are stored; everything else follows the account (see `model.ts`).
 * Cleared on sign-out (`lib/auth`).
 */
import { workout } from '@aurafit/core';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { newPlannedExercise } from '../schedule';
import { kvStateStorage } from '../store';
import { EMPTY_DRAFT, type ProgramSource, type SetupDraft, type SetupPlan, type SetupStart } from './model';

export interface SetupState extends SetupDraft {
  setSession: (split: workout.PersonalSplit, exercises: readonly workout.PlannedExercise[]) => void;
  /** Library picker (`/exercises?pick=setup`): `base` = the list shown before the first edit. */
  addExercise: (split: workout.PersonalSplit, slug: string) => void;
  resetSession: (split: workout.PersonalSplit) => void;
  /** `shown` = the added types on the page now (the current program's until something is changed). */
  addExtra: (split: workout.PersonalSplit, shown: readonly workout.PersonalSplit[]) => void;
  removeExtra: (split: workout.PersonalSplit, shown: readonly workout.PersonalSplit[]) => void;
  setWeekdays: (days: readonly number[] | null) => void;
  setSource: (source: ProgramSource) => void;
  setStart: (start: SetupStart) => void;
  /** The whole own week at once (day sheet): the other days keep the session they show. */
  setWeek: (assign: Readonly<Record<number, workout.PersonalSplit>>) => void;
  /** One time for every day: single-day times are dropped. */
  setTime: (startMin: number, windowMin: number, remind: boolean) => void;
  setDayStart: (day: number, startMin: number) => void;
  /** The day goes back to the common time; other days keep their own. */
  dropDayStart: (day: number, plan: Pick<SetupPlan, 'startMin' | 'days'>) => void;
  /** After saving: the used sessions now live in the program; unused edited ones stay here. */
  finish: (used: readonly workout.PersonalSplit[]) => void;
  clear: () => void;
}

const exerciseSchema = z.object({
  exerciseSlug: z.string().refine((s) => !!workout.getExercise(s)),
  sortOrder: z.number(),
  sets: z.number().int().min(1).max(10),
  repMin: z.number().int().min(1),
  repMax: z.number().int().min(1),
  targetRir: z.number().nullable(),
  restSec: z.number(),
  targetLoadKg: z.number().nullable(),
  backupExerciseSlug: z.string().nullable(),
  isExtra: z.boolean(),
});
const minuteSchema = z.number().int().min(0).max(1439);
const daySchema = z.number().int().min(1).max(7);
const splitSchema = z.enum(workout.PERSONAL_SPLITS);
const dayKey = z.string().regex(/^[1-7]$/);

/** Field by field, so one bad value never loses the rest of the draft. */
export function sanitizeDraft(value: unknown): SetupDraft {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const read = <T>(schema: z.ZodType<T>, raw: unknown, fallback: T): T => {
    const r = schema.safeParse(raw);
    return r.success ? r.data : fallback;
  };
  return {
    extras: read(z.array(z.enum(workout.EXTRA_SPLITS)).nullable(), v.extras, null),
    sessions: read(z.partialRecord(splitSchema, z.array(exerciseSchema)), v.sessions, {}),
    weekdays: read(z.array(daySchema).nullable(), v.weekdays, null),
    source: read(z.enum(['own', 'suggested']).nullable(), v.source, null),
    assign: read(z.record(dayKey, splitSchema), v.assign, {}),
    startMin: read(minuteSchema.nullable(), v.startMin, null),
    dayStart: read(z.record(dayKey, minuteSchema), v.dayStart, {}),
    windowMin: read(z.number().int().min(10).max(240).nullable(), v.windowMin, null),
    remind: read(z.boolean().nullable(), v.remind, null),
    start: read(z.enum(['today', 'nextWeek']).nullable(), v.start, null),
  };
}

const draftOf = (s: SetupDraft): SetupDraft => ({
  extras: s.extras,
  sessions: s.sessions,
  weekdays: s.weekdays,
  source: s.source,
  assign: s.assign,
  startMin: s.startMin,
  dayStart: s.dayStart,
  windowMin: s.windowMin,
  remind: s.remind,
  start: s.start,
});

const without = <T extends object>(record: T, keys: readonly PropertyKey[]): T =>
  Object.fromEntries(Object.entries(record).filter(([k]) => !keys.some((x) => String(x) === k))) as T;

export const useSetupStore = create<SetupState>()(
  persist(
    (set) => ({
      ...EMPTY_DRAFT,
      setSession: (split, exercises) =>
        set((s) => ({ sessions: { ...s.sessions, [split]: exercises.map((e, i) => ({ ...e, sortOrder: i + 1 })) } })),
      addExercise: (split, slug) =>
        set((s) => {
          const list = s.sessions[split] ?? [];
          return { sessions: { ...s.sessions, [split]: [...list, newPlannedExercise(slug, list.length + 1)] } };
        }),
      resetSession: (split) => set((s) => ({ sessions: without(s.sessions, [split]) })),
      addExtra: (split, shown) => set({ extras: [...shown.filter((x) => x !== split), split] }),
      removeExtra: (split, shown) =>
        set((s) => ({
          extras: shown.filter((x) => x !== split),
          sessions: without(s.sessions, [split]),
          // Its days go back to the default session.
          assign: Object.fromEntries(Object.entries(s.assign).filter(([, v]) => v !== split)),
        })),
      setWeekdays: (days) =>
        set((s) => ({
          weekdays: days ? workout.normalizeWeekdays(days) : null,
          // Sessions picked by hand stay on the days that are still trained.
          assign: days ? without(s.assign, [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.includes(d))) : {},
        })),
      setSource: (source) => set({ source }),
      setStart: (start) => set({ start }),
      setWeek: (assign) => set({ assign: { ...assign }, weekdays: workout.normalizeWeekdays(Object.keys(assign).map(Number)) }),
      setTime: (startMin, windowMin, remind) => set({ startMin, windowMin, remind, dayStart: {} }),
      setDayStart: (day, startMin) => set((s) => ({ dayStart: { ...s.dayStart, [day]: startMin } })),
      dropDayStart: (day, plan) =>
        set({
          startMin: plan.startMin,
          dayStart: Object.fromEntries(plan.days.filter((d) => d.ownStart && d.dayOfWeek !== day).map((d) => [d.dayOfWeek, d.startMin] as const)),
        }),
      finish: (used) => set((s) => ({ ...EMPTY_DRAFT, extras: s.extras, sessions: without(s.sessions, used) })),
      clear: () => set({ ...EMPTY_DRAFT }),
    }),
    {
      name: 'aurafit.scheduleSetup',
      version: 1,
      storage: createJSONStorage(() => kvStateStorage),
      partialize: (s) => draftOf(s),
      merge: (persisted, current) => ({ ...current, ...sanitizeDraft(persisted) }),
    }
  )
);
