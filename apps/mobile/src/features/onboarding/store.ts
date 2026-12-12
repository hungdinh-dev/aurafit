import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { kv } from '@/lib/storage';
import { z } from '@/lib/zod';

import { emptyDraft, type ChoiceValue, type SurveyDraft, type SurveyMode } from './draft';

export * from './draft';

/**
 * The survey answers on this device (zustand + `kv`, synchronous: hydrated before the first
 * render). Survives a reload and the full-page Google redirect on the web, so signing in at the
 * end never loses the answers. Cleared after the plan is saved.
 */
export const SURVEY_DRAFT_KEY = 'aurafit.survey.v1';
export const SURVEY_DRAFT_VERSION = 1;

type Actions = {
  /** Set (or with `null` remove) a choice answer. */
  setChoice: (key: string, value: ChoiceValue | null) => void;
  update: (patch: Partial<SurveyDraft>) => void;
  /** "Continue" pressed on a question. */
  markDone: (key: string) => void;
  /** Start over (after saving, or a draft of another account). */
  reset: (mode?: SurveyMode, userId?: string | null) => void;
  /** "Redo my plan": a fresh redo draft for this account, pre-filled with what is known. */
  startRedo: (userId: string, prefill: Partial<SurveyDraft>) => void;
};

export type SurveyStore = SurveyDraft & Actions;

const choiceValue = z.union([z.string().max(60), z.array(z.string().max(60)).max(12)]);
const num = z.number().nullable();

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Persisted shape; anything else (old / corrupt data) starts a fresh draft. Fields added later
 * default to their empty value, so drafts saved by an older build keep their answers.
 */
const persistedSchema = z.object({
  mode: z.enum(['onboarding', 'redo']),
  userId: z.string().max(80).nullable(),
  choices: z.record(z.string().max(60), choiceValue),
  sex: z.enum(['male', 'female']).nullable(),
  birthYear: num,
  heightCm: num,
  weightKg: num,
  targetWeightKg: num,
  targetSkipped: z.boolean(),
  experience: z.enum(['beginner', 'intermediate', 'advanced']).nullable().default(null),
  targetDate: localDate.nullable().default(null),
  trainingDays: z.array(z.number().int().min(1).max(7)).max(7),
  freeDaysPerWeek: num,
  done: z.array(z.string().max(60)).max(40),
  pendingSave: z.boolean(),
});

export function sanitizeDraft(value: unknown): SurveyDraft {
  const parsed = persistedSchema.safeParse(value);
  return parsed.success ? parsed.data : emptyDraft();
}

/** Only the data fields (what is persisted and what the pure helpers take). */
export function draftOf(s: SurveyDraft): SurveyDraft {
  return {
    mode: s.mode,
    userId: s.userId,
    choices: s.choices,
    sex: s.sex,
    birthYear: s.birthYear,
    heightCm: s.heightCm,
    weightKg: s.weightKg,
    targetWeightKg: s.targetWeightKg,
    targetSkipped: s.targetSkipped,
    experience: s.experience,
    targetDate: s.targetDate,
    trainingDays: s.trainingDays,
    freeDaysPerWeek: s.freeDaysPerWeek,
    done: s.done,
    pendingSave: s.pendingSave,
  };
}

const kvStorage: StateStorage = {
  getItem: (name) => kv.getString(name),
  setItem: (name, value) => kv.setString(name, value),
  removeItem: (name) => kv.remove(name),
};

/** Builds the store on a given storage (tests use an in-memory one). */
export function createSurveyStore(storage: StateStorage = kvStorage) {
  return create<SurveyStore>()(
    persist(
      (set) => ({
        ...emptyDraft(),
        setChoice: (key, value) =>
          set((s) => {
            const choices = { ...s.choices };
            if (value == null || (Array.isArray(value) && value.length === 0)) delete choices[key];
            else choices[key] = value;
            return { choices };
          }),
        update: (patch) => set(patch),
        markDone: (key) => set((s) => (s.done.includes(key) ? s : { done: [...s.done, key] })),
        reset: (mode = 'onboarding', userId = null) => set(emptyDraft(mode, userId)),
        startRedo: (userId, prefill) => set({ ...emptyDraft('redo', userId), ...prefill, mode: 'redo', userId, done: [] }),
      }),
      {
        name: SURVEY_DRAFT_KEY,
        version: SURVEY_DRAFT_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (s) => draftOf(s),
        merge: (persisted, current) => ({ ...current, ...sanitizeDraft(persisted) }),
      }
    )
  );
}

export const useSurveyDraft = createSurveyStore();
