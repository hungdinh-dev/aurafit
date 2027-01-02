import type { workout } from '@aurafit/core';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { kv } from '@/lib/storage';

import type { DraftExercise } from './sessionLogic';
import type { SessionOrder } from './sessionOrder';

/** The workout being trained right now (one at a time). Server data stays in TanStack Query. */
export interface ActiveSession {
  /** `workout_sessions.id`, or `local-…` in preview mode / offline. */
  id: string;
  local: boolean;
  title: string;
  startedAt: string;
  programId: string | null;
  plannedSessionId: string | null;
  rotationIndex: number | null;
  rotationCount: number | null;
  profileKind: workout.EquipmentProfileKind;
  inventory: workout.GymInventory | undefined;
  exercises: DraftExercise[];
  currentIndex: number;
  /** Session RPE 1–10 picked on the summary before saving (optional). */
  rpe?: number | null;
  /** Free-text note typed on the summary before saving (optional). */
  note?: string;
}

/** Session reflection on the summary (screen 65): whole-session RPE 1–10 and a short note. */
export interface SessionReflection {
  rpe: number | null;
  note: string | null;
}

/**
 * A finished session as shown on the summary (screen 65): kept on the device so the summary
 * survives a reload / works offline and in preview mode, and so the next summary can compare
 * with it. Server sessions are re-read from Supabase when they are not in this list.
 */
export interface FinishedSession extends SessionReflection {
  id: string;
  local: boolean;
  title: string;
  startedAt: string;
  endedAt: string;
  plannedSessionId: string | null;
  profileKind: workout.EquipmentProfileKind;
  /** In session order: planned set count (draft rows) and the sets actually done. */
  exercises: { slug: string; plannedSets: number; sets: workout.SetLog[] }[];
}

/** A place chosen for one local date. */
export interface DayKind {
  date: string;
  kind: workout.EquipmentProfileKind;
}

/** Place used on `date`: the one-day choice when it is for that date, else the default. */
export function kindForDay(s: Pick<WorkoutState, 'profileKind' | 'todayKind'>, date: string): workout.EquipmentProfileKind {
  return s.todayKind && s.todayKind.date === date ? s.todayKind.kind : s.profileKind;
}

export interface RestState {
  /** Epoch ms when the rest ends. */
  endsAt: number;
  durationSec: number;
  notificationId: string | null;
  /** Exercise / set the rest leads to. */
  exerciseIndex: number;
  setIndex: number;
}

export interface WorkoutState {
  active: ActiveSession | null;
  rest: RestState | null;
  /** Default place / equipment profile (WRK-02); gym unless changed in Lịch tập › Mặc định. */
  profileKind: workout.EquipmentProfileKind;
  /** T1c: a place chosen for one day only ("Phòng gym ▾" on the Train tab); other days use the default. */
  todayKind: DayKind | null;
  /** Readiness "lighter session" accepted for today's session. */
  lighter: boolean;
  /** Local date whose session is trained in its 20-minute version (HLT-02, board CI1c); other days stay as planned. */
  shortDate: string | null;
  /** Sets logged without an account (preview) – feeds recovery / volume locally. */
  localHistory: workout.SetLog[];
  /** Gym inventory edited without an account. */
  localInventory: Partial<Record<workout.EquipmentProfileKind, workout.GymInventory>>;
  /** Last finished sessions on this device, oldest first (bounded, see `pruneFinished`). */
  finished: FinishedSession[];
  begin: (session: ActiveSession) => void;
  updateExercise: (index: number, fn: (ex: DraftExercise) => DraftExercise) => void;
  setExercises: (fn: (list: DraftExercise[]) => DraftExercise[]) => void;
  setCurrent: (index: number) => void;
  /** Another order (sessionOrder.ts): the open exercise and the rest target move with it. */
  reorder: (order: SessionOrder<DraftExercise>) => void;
  /** RPE / note of the running session (summary review, before saving). */
  setReflection: (patch: { rpe?: number | null; note?: string }) => void;
  end: () => void;
  recordFinished: (session: FinishedSession) => void;
  updateFinished: (id: string, patch: Partial<SessionReflection>) => void;
  setRest: (rest: RestState | null) => void;
  setProfileKind: (kind: workout.EquipmentProfileKind) => void;
  /** Place for `date` only; the default (or null) clears it. */
  setTodayKind: (date: string, kind: workout.EquipmentProfileKind | null) => void;
  setLighter: (lighter: boolean) => void;
  setShort: (date: string, on: boolean) => void;
  pushLocalHistory: (sets: readonly workout.SetLog[]) => void;
  removeLocalHistory: (predicate: (set: workout.SetLog) => boolean) => void;
  setLocalInventory: (kind: workout.EquipmentProfileKind, inventory: workout.GymInventory) => void;
}

// ---------------------------------------------------------------------------------------------
// Persistence (A7): the running session must survive an app restart (iOS) and a reload or tab
// eviction (web). `lighter` is a per-day choice made before starting, so it stays in memory.

export type PersistedWorkout = Pick<
  WorkoutState,
  'active' | 'rest' | 'profileKind' | 'todayKind' | 'shortDate' | 'localHistory' | 'localInventory' | 'finished'
>;

export const WORKOUT_STORE_KEY = 'aurafit.workout';
/** Bump with a step in `migrateWorkout` whenever the persisted shape changes. */
export const WORKOUT_STORE_VERSION = 5;
/** Preview-mode sets kept on the device: covers recovery (8 d) and the Train tab (14 d), bounded in size. */
export const LOCAL_HISTORY_DAYS = 35;
export const LOCAL_HISTORY_MAX = 400;
/** Finished sessions kept for the summary (same age limit as the local history). */
export const FINISHED_MAX = 10;
/** Longest summary note (characters). */
export const NOTE_MAX_LENGTH = 500;

const PROFILE_KINDS: readonly workout.EquipmentProfileKind[] = ['gym', 'home', 'bodyweight'];
const DAY_MS = 86_400_000;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function isActiveSession(v: unknown): v is ActiveSession {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.startedAt === 'string' &&
    typeof v.currentIndex === 'number' &&
    Array.isArray(v.exercises) &&
    v.exercises.every((e) => isRecord(e) && typeof e.slug === 'string' && Array.isArray(e.sets))
  );
}

function isRestState(v: unknown): v is RestState {
  return (
    isRecord(v) &&
    typeof v.endsAt === 'number' &&
    typeof v.durationSec === 'number' &&
    typeof v.exerciseIndex === 'number' &&
    typeof v.setIndex === 'number'
  );
}

const isSetLog = (s: unknown): s is workout.SetLog =>
  isRecord(s) && typeof s.exerciseSlug === 'string' && typeof s.completedAt === 'string';

function isFinishedSession(v: unknown): v is FinishedSession {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.startedAt === 'string' &&
    typeof v.endedAt === 'string' &&
    Array.isArray(v.exercises) &&
    v.exercises.every(
      (e) => isRecord(e) && typeof e.slug === 'string' && typeof e.plannedSets === 'number' && Array.isArray(e.sets) && e.sets.every(isSetLog)
    )
  );
}

/** Newest preview sets within `LOCAL_HISTORY_DAYS`, at most `LOCAL_HISTORY_MAX`. */
export function pruneLocalHistory(history: readonly workout.SetLog[], now: number): workout.SetLog[] {
  const since = now - LOCAL_HISTORY_DAYS * DAY_MS;
  const recent = history.filter((s) => {
    const at = Date.parse(s.completedAt);
    return Number.isNaN(at) || at >= since;
  });
  return recent.length > LOCAL_HISTORY_MAX ? recent.slice(recent.length - LOCAL_HISTORY_MAX) : recent;
}

/** Newest finished sessions within `LOCAL_HISTORY_DAYS`, at most `FINISHED_MAX`, oldest first. */
export function pruneFinished(list: readonly FinishedSession[], now: number): FinishedSession[] {
  const since = now - LOCAL_HISTORY_DAYS * DAY_MS;
  const recent = list.filter((s) => Date.parse(s.endedAt) >= since);
  return recent.length > FINISHED_MAX ? recent.slice(recent.length - FINISHED_MAX) : recent;
}

/** What gets written to storage: the running session, its rest timer and local preview data. */
export function partializeWorkout(s: WorkoutState, now = Date.now()): PersistedWorkout {
  return {
    active: s.active,
    rest: s.active ? s.rest : null,
    profileKind: s.profileKind,
    todayKind: s.todayKind,
    shortDate: s.shortDate,
    localHistory: pruneLocalHistory(s.localHistory, now),
    localInventory: s.localInventory,
    finished: pruneFinished(s.finished, now),
  };
}

/**
 * Validates a stored value field by field so a corrupt or foreign entry can never crash the app;
 * anything unusable falls back to the defaults. A rest that ended while the app was closed is dropped.
 */
export function sanitizePersisted(value: unknown, now = Date.now()): Partial<PersistedWorkout> {
  if (!isRecord(value)) return {};
  const out: Partial<PersistedWorkout> = {};
  const active = isActiveSession(value.active) ? value.active : null;
  out.active = active;
  out.rest = active && isRestState(value.rest) && value.rest.endsAt > now ? value.rest : null;
  if (typeof value.profileKind === 'string' && (PROFILE_KINDS as readonly string[]).includes(value.profileKind)) {
    out.profileKind = value.profileKind as workout.EquipmentProfileKind;
  }
  const tk = value.todayKind;
  out.todayKind =
    isRecord(tk) && typeof tk.date === 'string' && (PROFILE_KINDS as readonly unknown[]).includes(tk.kind)
      ? { date: tk.date, kind: tk.kind as workout.EquipmentProfileKind }
      : null;
  out.shortDate = typeof value.shortDate === 'string' ? value.shortDate : null;
  if (Array.isArray(value.localHistory)) {
    out.localHistory = pruneLocalHistory(value.localHistory.filter(isSetLog), now);
  }
  if (isRecord(value.localInventory)) {
    out.localInventory = value.localInventory as PersistedWorkout['localInventory'];
  }
  if (Array.isArray(value.finished)) {
    out.finished = pruneFinished(
      value.finished.filter(isFinishedSession).map((f) => ({
        ...f,
        local: f.local === true,
        plannedSessionId: typeof f.plannedSessionId === 'string' ? f.plannedSessionId : null,
        profileKind: (PROFILE_KINDS as readonly unknown[]).includes(f.profileKind) ? f.profileKind : 'gym',
        rpe: typeof f.rpe === 'number' ? f.rpe : null,
        note: typeof f.note === 'string' ? f.note : null,
      })),
      now
    );
  }
  return out;
}

/**
 * Upgrades a stored value written by an older `WORKOUT_STORE_VERSION`. Version 0 never existed
 * (the store was memory-only before A7). Steps:
 * - 1 → 2: `finished` (workout summary) added; a missing list restores as `[]` in `sanitizePersisted`.
 * - 2 → 3: `todayKind` (place for one day, T1c) added; a missing value restores as `null`.
 * - 3 → 4: `shortDate` (20-minute version of one day's session) added; a missing value restores as `null`.
 * - 4 → 5: the default place goes back to the gym once (PO 2/1/2027). Until then, looking at another
 *   tab of Kho dụng cụ changed the default without saying so, so a stored "home" or "no equipment"
 *   cannot be trusted. It is set again in Lịch tập › Nơi tập.
 */
export function migrateWorkout(persisted: unknown, fromVersion: number): PersistedWorkout {
  if (fromVersion < 5 && isRecord(persisted)) return { ...persisted, profileKind: 'gym' } as PersistedWorkout;
  return persisted as PersistedWorkout;
}

/** `kv` (Keychain on iOS, localStorage on web) as a zustand storage. Both are synchronous, so
 * the store is hydrated before the first render – no "no active session" flash after a reload. */
export const kvStateStorage: StateStorage = {
  getItem: (name) => kv.getString(name),
  setItem: (name, value) => kv.setString(name, value),
  removeItem: (name) => kv.remove(name),
};

/** Builds the store on a given storage (tests use an in-memory one). */
export function createWorkoutStore(storage: StateStorage = kvStateStorage) {
  return create<WorkoutState>()(
    persist(
      (set) => ({
        active: null,
        rest: null,
        profileKind: 'gym',
        todayKind: null,
        lighter: false,
        shortDate: null,
        localHistory: [],
        localInventory: {},
        finished: [],
        begin: (session) => set({ active: session, rest: null }),
        updateExercise: (index, fn) =>
          set((s) =>
            s.active
              ? { active: { ...s.active, exercises: s.active.exercises.map((e, i) => (i === index ? fn(e) : e)) } }
              : s
          ),
        setExercises: (fn) => set((s) => (s.active ? { active: { ...s.active, exercises: fn(s.active.exercises) } } : s)),
        setCurrent: (index) => set((s) => (s.active ? { active: { ...s.active, currentIndex: index } } : s)),
        reorder: ({ exercises, currentIndex, restIndex }) =>
          set((s) => {
            if (!s.active) return s;
            const was = s.rest ? s.active.exercises[s.rest.exerciseIndex]?.key : undefined;
            const rest =
              s.rest && restIndex !== null
                ? // Another exercise is next: the rest leads to its first set.
                  { ...s.rest, exerciseIndex: restIndex, setIndex: exercises[restIndex]?.key === was ? s.rest.setIndex : 0 }
                : s.rest;
            return { active: { ...s.active, exercises, currentIndex }, rest };
          }),
        setReflection: (patch) => set((s) => (s.active ? { active: { ...s.active, ...patch } } : s)),
        end: () => set({ active: null, rest: null, lighter: false }),
        recordFinished: (session) =>
          set((s) => ({ finished: pruneFinished([...s.finished.filter((f) => f.id !== session.id), session], Date.now()) })),
        updateFinished: (id, patch) =>
          set((s) => ({ finished: s.finished.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
        setRest: (rest) => set({ rest }),
        setProfileKind: (profileKind) => set({ profileKind }),
        setTodayKind: (date, kind) =>
          set((s) => ({ todayKind: kind === null || kind === s.profileKind ? null : { date, kind } })),
        setLighter: (lighter) => set({ lighter }),
        setShort: (date, on) => set((s) => (on ? { shortDate: date } : s.shortDate === date ? { shortDate: null } : s)),
        pushLocalHistory: (sets) => set((s) => ({ localHistory: [...s.localHistory, ...sets] })),
        removeLocalHistory: (predicate) => set((s) => ({ localHistory: s.localHistory.filter((x) => !predicate(x)) })),
        setLocalInventory: (kind, inventory) => set((s) => ({ localInventory: { ...s.localInventory, [kind]: inventory } })),
      }),
      {
        name: WORKOUT_STORE_KEY,
        version: WORKOUT_STORE_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (s) => partializeWorkout(s),
        migrate: migrateWorkout,
        merge: (persisted, current) => ({ ...current, ...sanitizePersisted(persisted) }),
      }
    )
  );
}

export const useWorkoutStore = createWorkoutStore();
