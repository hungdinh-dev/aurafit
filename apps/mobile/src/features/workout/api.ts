/**
 * Workout data (WRK-*): typed Supabase queries wrapped in TanStack Query.
 * `set_logs` / `planned_exercises` reference `exercises.id`; the app works with slugs (core), so a
 * cached slug ↔ id map translates both ways. Score / XP / PR / recovery tables are read-only here.
 */
import { time, workout, type coach } from '@aurafit/core';
import type { Json, Tables, TablesInsert, TablesUpdate } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import {
  PAST_LOG_MAX_DAYS,
  becomesLoggedLater,
  countOutside,
  isCorrected,
  moveSetTimes,
  spreadSetTimes,
  type OtherSession,
  type ReviewWindows,
  type SessionWindow,
} from './pastLog';
import { leaveSession } from './leaveSession';
import { ENDING_SESSION, fetchServerSession } from './serverSession';
import { attachLogId } from './sessionLogic';
import { hasUnsentSets, lastSetEnd, lostAnswers, settleEnded, unsentSets, type SessionEnd } from './sessionReconcile';
import { swapInFinished } from './sessionSwap';
import { useWorkoutStore, type ActiveSession } from './store';
import {
  bestsFromHistory,
  mergeBests,
  moveFinished,
  previousComparable,
  tickedSetTimes,
  totalsOf,
  type ComparableRef,
  type SessionTotals,
} from './summary';

// ---------------------------------------------------------------------------------------------
// Keys & helpers

export const workoutKeys = {
  all: ['workout'] as const,
  exerciseIds: ['workout', 'exerciseIds'] as const,
  profiles: (userId: string) => ['workout', 'profiles', userId] as const,
  program: (userId: string) => ['workout', 'program', userId] as const,
  sets: (userId: string, days: number) => ['workout', 'sets', userId, days] as const,
  sessions: (userId: string, from: string) => ['workout', 'sessions', userId, from] as const,
  records: (userId: string, slug: string) => ['workout', 'records', userId, slug] as const,
  recordHistory: (userId: string) => ['workout', 'recordHistory', userId] as const,
  history: (userId: string, slug: string) => ['workout', 'history', userId, slug] as const,
  readiness: (userId: string, day: string) => ['workout', 'readiness', userId, day] as const,
  session: (userId: string, id: string) => ['workout', 'session', userId, id] as const,
  priorBests: (userId: string, beforeIso: string, slugs: string) => ['workout', 'priorBests', userId, beforeIso, slugs] as const,
  previous: (userId: string, id: string) => ['workout', 'previous', userId, id] as const,
  dayScore: (userId: string, day: string) => ['workout', 'dayScore', userId, day] as const,
};

/** True when data can be read from / written to Supabase (signed in + configured). */
export function useCanSync(): boolean {
  const { user } = useAuth();
  return !!user && isSupabaseConfigured;
}

export function todayLocal(now: Date = new Date()): string {
  return time.localDate(now, deviceTimeZone());
}

const num = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : typeof v === 'number' ? v : Number(v);

type ExerciseIdMap = { bySlug: Map<string, string>; byId: Map<string, string> };

async function fetchExerciseIds(): Promise<ExerciseIdMap> {
  assertSupabase();
  const { data, error } = await supabase.from('exercises').select('id, slug');
  if (error) throw error;
  const bySlug = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const row of data) {
    bySlug.set(row.slug, row.id);
    byId.set(row.id, row.slug);
  }
  return { bySlug, byId };
}

function exerciseIds(qc: QueryClient): Promise<ExerciseIdMap> {
  return qc.ensureQueryData({ queryKey: workoutKeys.exerciseIds, queryFn: fetchExerciseIds, staleTime: Infinity });
}

function requireId(map: ExerciseIdMap, slug: string): string {
  const id = map.bySlug.get(slug);
  if (!id) throw new Error(`exercise_not_seeded:${slug}`);
  return id;
}

// ---------------------------------------------------------------------------------------------
// Equipment profiles (WRK-02 / WRK-18)

const inventorySchema = z
  .object({
    bars: z.array(z.object({ type: z.string(), kg: z.number().positive() })).optional(),
    plates_kg: z.array(z.number().positive()).optional(),
    plate_counts: z.record(z.string(), z.number().int().nonnegative()).optional(),
    dumbbells_kg: z.array(z.number().positive()).optional(),
    machines: z
      .record(z.string(), z.object({ step_kg: z.number().positive(), min_kg: z.number().optional(), max_kg: z.number().optional() }))
      .optional(),
    bands: z.array(z.object({ color: z.string(), kg_equiv: z.number().nonnegative() })).optional(),
    kettlebells_kg: z.array(z.number().positive()).optional(),
  })
  .catch({});

export function parseInventory(value: Json | null | undefined): workout.GymInventory {
  return inventorySchema.parse(value ?? {});
}

export const EQUIPMENT_CODES: readonly workout.EquipmentCode[] = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'smith_machine',
  'bodyweight',
  'pullup_bar',
  'band',
  'kettlebell',
];

/** Equipment assumed for each place type until the user edits it. */
export const DEFAULT_EQUIPMENT: Readonly<Record<workout.EquipmentProfileKind, readonly workout.EquipmentCode[]>> = {
  gym: EQUIPMENT_CODES,
  home: ['dumbbell', 'band', 'kettlebell', 'bodyweight', 'pullup_bar'],
  bodyweight: ['bodyweight'],
};

/** Band presets shown before the user declares their own (SpecialLoad mockup). */
export const DEFAULT_BANDS: readonly { color: string; kg_equiv: number }[] = [
  { color: 'yellow', kg_equiv: 5 },
  { color: 'red', kg_equiv: 11 },
  { color: 'blue', kg_equiv: 16 },
  { color: 'black', kg_equiv: 23 },
];

export interface GymProfile {
  id: string | null;
  name: string;
  kind: workout.EquipmentProfileKind;
  equipment: workout.EquipmentCode[];
  inventory: workout.GymInventory;
  isDefault: boolean;
}

const kindSchema = z.enum(['gym', 'home', 'bodyweight']);
const equipmentSchema = z.enum(EQUIPMENT_CODES as [workout.EquipmentCode, ...workout.EquipmentCode[]]);

function toProfile(row: Tables<'equipment_profiles'>): GymProfile {
  const kind = kindSchema.catch('gym').parse(row.kind);
  const equipment = row.equipment_codes.flatMap((c) => {
    const r = equipmentSchema.safeParse(c);
    return r.success ? [r.data] : [];
  });
  return {
    id: row.id,
    name: row.name,
    kind,
    equipment: equipment.length ? equipment : [...DEFAULT_EQUIPMENT[kind]],
    inventory: parseInventory(row.inventory),
    isDefault: row.is_default,
  };
}

export function useEquipmentProfiles() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.profiles(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<GymProfile[]> => {
      assertSupabase();
      const { data, error } = await supabase.from('equipment_profiles').select('*').order('created_at');
      if (error) throw error;
      return data.map(toProfile);
    },
  });
}

/** The profile for a place type: saved one (signed in), local edits (preview) or defaults. */
export function useGymProfile(kind: workout.EquipmentProfileKind): { profile: GymProfile; isLoading: boolean } {
  const profiles = useEquipmentProfiles();
  const local = useWorkoutStore((s) => s.localInventory[kind]);
  const saved = profiles.data?.find((p) => p.kind === kind);
  if (saved) return { profile: saved, isLoading: false };
  return {
    profile: {
      id: null,
      name: '',
      kind,
      equipment: [...DEFAULT_EQUIPMENT[kind]],
      inventory: local ?? {},
      isDefault: false,
    },
    isLoading: profiles.isLoading,
  };
}

export function useSaveGymProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const setLocal = useWorkoutStore((s) => s.setLocalInventory);
  return useMutation({
    mutationFn: async (profile: GymProfile): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        setLocal(profile.kind, profile.inventory);
        return;
      }
      const row = {
        name: profile.name,
        kind: profile.kind,
        equipment_codes: profile.equipment,
        inventory: profile.inventory as NonNullable<Json>,
      };
      if (profile.id) {
        const { error } = await supabase.from('equipment_profiles').update(row).eq('id', profile.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('equipment_profiles').insert({ ...row, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', 'profiles'] }),
  });
}

// ---------------------------------------------------------------------------------------------
// Program (WRK-03 / WRK-15 / WRK-20)

export interface PlanSession {
  id: string;
  weekNo: number;
  dayOfWeek: number | null;
  name: string;
  isDeload: boolean;
  rotationIndex: number | null;
  exercises: workout.PlannedExercise[];
  /** Planned start time ('HH:MM:SS', the user's local time), null = not set (WRK-34 L1f2). */
  startTime: string | null;
  /** Reminder this many minutes before `startTime`, null = no reminder. */
  remindBeforeMin: number | null;
}

export interface ActiveProgram {
  id: string;
  split: workout.ProgramSplit;
  daysPerWeek: number;
  totalWeeks: number;
  startedOn: string;
  scheduleMode: workout.ScheduleMode;
  nextRotationIndex: number;
  /** `programs.generator_version`: `workout.PERSONAL_VERSION` = composed by the user (WRK-40). */
  generatorVersion?: string | null;
  /** Length of the training window in minutes. */
  sessionMinutes?: number | null;
  sessions: PlanSession[];
}

function toPlannedExercise(e: Tables<'planned_exercises'>, ids: ExerciseIdMap): workout.PlannedExercise | null {
  const slug = ids.byId.get(e.exercise_id);
  if (!slug) return null;
  const known = workout.getExercise(slug);
  return {
    exerciseSlug: slug,
    sortOrder: e.sort_order,
    sets: e.sets,
    repMin: e.rep_min ?? known?.defaultRepMin ?? 8,
    repMax: e.rep_max ?? known?.defaultRepMax ?? 12,
    targetRir: e.target_rir,
    restSec: e.rest_sec ?? known?.defaultRestSec ?? 90,
    targetLoadKg: num(e.target_load_kg),
    backupExerciseSlug: e.backup_exercise_id ? (ids.byId.get(e.backup_exercise_id) ?? null) : null,
    isExtra: e.is_extra,
  };
}

export function useActiveProgram() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.program(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<ActiveProgram | null> => {
      assertSupabase();
      const { data: program, error } = await supabase
        .from('programs')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!program) return null;
      const ids = await exerciseIds(qc);
      const { data: sessions, error: sErr } = await supabase
        .from('planned_sessions')
        .select('*, planned_exercises(*)')
        .eq('program_id', program.id)
        .order('week_no');
      if (sErr) throw sErr;
      return {
        id: program.id,
        split: z.enum(['full_body', 'upper_lower', 'ppl']).catch('full_body').parse(program.split),
        daysPerWeek: program.days_per_week,
        totalWeeks: program.total_weeks ?? 8,
        startedOn: program.started_on,
        scheduleMode: program.schedule_mode === 'rotation' ? 'rotation' : 'weekday',
        nextRotationIndex: program.next_rotation_index,
        generatorVersion: program.generator_version,
        sessionMinutes: program.session_minutes,
        sessions: sessions.map((s) => ({
          id: s.id,
          weekNo: s.week_no,
          dayOfWeek: s.day_of_week,
          name: s.name,
          isDeload: s.is_deload,
          rotationIndex: s.rotation_index,
          startTime: s.start_time ?? null,
          remindBeforeMin: s.remind_before_min ?? null,
          exercises: s.planned_exercises.flatMap((e) => toPlannedExercise(e, ids) ?? []),
        })),
      };
    },
  });
}

/** A session of the current week carried over from the previous program (WRK-40). */
export type LeadSession = Pick<PlanSession, 'name' | 'isDeload' | 'exercises' | 'startTime' | 'remindBeforeMin'> & { dayOfWeek: number };

export interface CreateProgramInput {
  program: workout.ProgramDraft;
  sessionName: (rotationIndex: number) => string;
  equipmentProfileId?: string | null;
  /** Start time and reminder by weekday (WRK-40); without it the times are set later. */
  startTimes?: Readonly<Record<number, { startTime: string; remindBeforeMin: number | null }>>;
  /**
   * Start next Monday: this week's sessions of the old program (may be empty). They become week 1,
   * counted from this Monday, and the new block follows from week 2, so the active program always
   * covers today and the reminders and the daily scoring need no second program. Saved without a
   * rotation index, which is how they are told apart (`leadWeeks`).
   */
  lead?: readonly LeadSession[] | null;
}

export function useCreateProgram() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ program, sessionName, equipmentProfileId, startTimes, lead }: CreateProgramInput): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const ids = await exerciseIds(qc);
      // The current program stays active until the new one is complete: a failed save changes nothing.
      const { data: created, error } = await supabase
        .from('programs')
        .insert({
          user_id: user.id,
          goal_type: program.goalType,
          split: program.split,
          days_per_week: program.daysPerWeek,
          session_minutes: program.sessionMinutes,
          total_weeks: program.totalWeeks + (lead ? 1 : 0),
          generator_version: program.generatorVersion,
          schedule_mode: program.scheduleMode,
          next_rotation_index: 0,
          started_on: lead ? time.startOfWeek(todayLocal()) : todayLocal(),
          status: 'archived',
        })
        .select('id')
        .single();
      if (error) throw error;
      try {
        const sessions = program.weeks.flatMap((w) => w.sessions);
        const leadRows = (lead ?? []).map((s) => ({
          program_id: created.id,
          user_id: user.id,
          week_no: 1,
          day_of_week: s.dayOfWeek,
          name: s.name,
          is_deload: s.isDeload,
          rotation_index: null,
          equipment_profile_id: equipmentProfileId ?? null,
          start_time: s.startTime,
          remind_before_min: s.remindBeforeMin,
        }));
        const newRows = sessions.map((s) => ({
          program_id: created.id,
          user_id: user.id,
          week_no: s.weekNo + (lead ? 1 : 0),
          day_of_week: s.dayOfWeek,
          name: sessionName(s.rotationIndex),
          is_deload: s.isDeload,
          rotation_index: s.rotationIndex,
          equipment_profile_id: equipmentProfileId ?? null,
          start_time: s.dayOfWeek === null ? null : (startTimes?.[s.dayOfWeek]?.startTime ?? null),
          remind_before_min: s.dayOfWeek === null ? null : (startTimes?.[s.dayOfWeek]?.remindBeforeMin ?? null),
        }));
        const sessionRows: TablesInsert<'planned_sessions'>[] = [...leadRows, ...newRows];
        const { data: inserted, error: sErr } = await supabase.from('planned_sessions').insert(sessionRows).select('id');
        if (sErr) throw sErr;
        const exerciseRows: TablesInsert<'planned_exercises'>[] = [...(lead ?? []), ...sessions].flatMap((s, i) =>
          s.exercises.map((e) => ({
            planned_session_id: inserted[i]!.id,
            exercise_id: requireId(ids, e.exerciseSlug),
            sort_order: e.sortOrder,
            sets: e.sets,
            rep_min: e.repMin,
            rep_max: e.repMax,
            target_rir: e.targetRir,
            rest_sec: e.restSec,
            target_load_kg: e.targetLoadKg,
            is_extra: e.isExtra,
            backup_exercise_id: e.backupExerciseSlug ? (ids.bySlug.get(e.backupExerciseSlug) ?? null) : null,
          }))
        );
        for (let i = 0; i < exerciseRows.length; i += 400) {
          const { error: eErr } = await supabase.from('planned_exercises').insert(exerciseRows.slice(i, i + 400));
          if (eErr) throw eErr;
        }
        const activated = await supabase.from('programs').update({ status: 'active' }).eq('id', created.id);
        if (activated.error) throw activated.error;
        const archived = await supabase.from('programs').update({ status: 'archived' }).eq('status', 'active').neq('id', created.id);
        if (archived.error) throw archived.error;
      } catch (e) {
        // Best effort: the half-written program goes away with its sessions.
        await supabase.from('programs').delete().eq('id', created.id);
        throw e;
      }
      return created.id;
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['workout', 'program'] }),
        // The energy target counts the days and minutes of the active program.
        qc.invalidateQueries({ queryKey: ['workout', 'energy-plan'] }),
      ]),
  });
}

export interface SaveScheduleInput {
  /** Planned sessions that get these exercises (this weekday / rotation slot, this week onwards). */
  sessions: readonly { id: string; isDeload: boolean }[];
  exercises: readonly workout.PlannedExercise[];
}

/**
 * Lịch tập (WRK-30): replace the exercises of the given planned sessions. Deload sessions get the
 * deload version (about half the sets, RIR + 2) so the block keeps its easy weeks.
 */
export function useSaveSchedule() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ sessions, exercises }: SaveScheduleInput): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      if (sessions.length === 0) return;
      const ids = await exerciseIds(qc);
      const rows: TablesInsert<'planned_exercises'>[] = sessions.flatMap((s) =>
        exercises.map((raw, i) => {
          const e = s.isDeload ? workout.deloadExercise(raw) : raw;
          return {
            planned_session_id: s.id,
            exercise_id: requireId(ids, e.exerciseSlug),
            sort_order: i + 1,
            sets: e.sets,
            rep_min: e.repMin,
            rep_max: e.repMax,
            target_rir: e.targetRir,
            rest_sec: e.restSec,
            target_load_kg: e.targetLoadKg,
            is_extra: e.isExtra,
            backup_exercise_id: e.backupExerciseSlug ? (ids.bySlug.get(e.backupExerciseSlug) ?? null) : null,
          };
        })
      );
      const del = await supabase
        .from('planned_exercises')
        .delete()
        .in(
          'planned_session_id',
          sessions.map((s) => s.id)
        );
      if (del.error) throw del.error;
      for (let i = 0; i < rows.length; i += 400) {
        const { error } = await supabase.from('planned_exercises').insert(rows.slice(i, i + 400));
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workout', 'program'] }),
  });
}

export interface SaveSessionTimeInput {
  sessionIds: readonly string[];
  /** 'HH:MM:SS' local time, null = clear. */
  startTime: string | null;
  remindBeforeMin: number | null;
}

/** Giờ tập (WRK-34, L1f2): set the start time and reminder of the given planned sessions. */
export function useSaveSessionTime() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ sessionIds, startTime, remindBeforeMin }: SaveSessionTimeInput): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      if (sessionIds.length === 0) return;
      const { error } = await supabase
        .from('planned_sessions')
        .update({ start_time: startTime, remind_before_min: startTime === null ? null : remindBeforeMin })
        .in('id', [...sessionIds]);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workout', 'program'] }),
  });
}

/**
 * Đổi buổi "Mọi Thứ …" (WRK-33, L1d): moves planned sessions to other weekdays (one update per
 * target weekday). Changes are from `weekdayChanges`; the one-date change uses day overrides instead.
 */
export function useUpdateSessionDays() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (changes: readonly { id: string; dayOfWeek: number }[]): Promise<void> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const byDay = new Map<number, string[]>();
      for (const c of changes) byDay.set(c.dayOfWeek, [...(byDay.get(c.dayOfWeek) ?? []), c.id]);
      for (const [day, ids] of byDay) {
        const { error } = await supabase.from('planned_sessions').update({ day_of_week: day }).in('id', ids);
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workout'] }),
  });
}

/** Training preferences used by the generator (latest goal + experience level). */
/**
 * Training goal for program choice. "Giảm mỡ, tăng cơ" (recomp, NUT-17) trains like muscle gain –
 * progressive resistance training is what keeps and builds muscle in a deficit – while its nutrition
 * side stays a deficit.
 */
export function trainingGoal(goalType: unknown): workout.GoalType {
  const goal = z.enum(['lose_fat', 'maintain', 'gain_muscle', 'recomp']).catch('maintain').parse(goalType);
  return goal === 'recomp' ? 'gain_muscle' : goal;
}

export function useTrainingPrefs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workout', 'prefs', user?.id ?? 'anonymous'],
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<{ goal: workout.GoalType; level: workout.ExperienceLevel | null }> => {
      assertSupabase();
      const [goal, profile] = await Promise.all([
        supabase.from('goals').select('goal_type').order('effective_from', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('profiles').select('experience_level').eq('user_id', user!.id).maybeSingle(),
      ]);
      if (goal.error) throw goal.error;
      if (profile.error) throw profile.error;
      return {
        goal: trainingGoal(goal.data?.goal_type),
        level: z.enum(['beginner', 'intermediate', 'advanced']).nullable().catch(null).parse(profile.data?.experience_level ?? null),
      };
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Sessions & sets (WRK-04 / WRK-05 / WRK-07)

export interface SessionRow {
  id: string;
  localDate: string;
  status: string;
  plannedSessionId: string | null;
  /** Logged sets; 0 = nothing was logged. */
  setCount: number;
}

export function useWorkoutSessions(fromDate: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.sessions(user?.id ?? 'anonymous', fromDate),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<SessionRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, status, planned_session_id, set_logs(count)')
        .gte('local_date', fromDate)
        .order('local_date')
        .order('started_at');
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        localDate: r.local_date,
        status: r.status,
        plannedSessionId: r.planned_session_id,
        setCount: r.set_logs[0]?.count ?? 0,
      }));
    },
  });
}

/** A finished workout with its times and the planned session it came from (weekly report, WRK-44). */
export interface CompletedSession {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  planned: Pick<PlanSession, 'id' | 'name' | 'exercises'> | null;
}

/** Completed workouts covering the same window as `useTrainingSets(setWindowFor(days))`, oldest first. */
export function useCompletedSessions(days: number) {
  const qc = useQueryClient();
  const { user } = useAuth();
  // One day more than the sets, so no set at the edge misses its session.
  const from = time.addDays(todayLocal(), -(setWindowFor(days) + 1));
  return useQuery({
    queryKey: ['workout', 'completedSessions', user?.id ?? 'anonymous', from],
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<CompletedSession[]> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, started_at, ended_at, planned_sessions(id, name, planned_exercises(*))')
        .eq('status', 'completed')
        .gte('local_date', from)
        .order('local_date')
        .order('started_at');
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        localDate: r.local_date,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        planned: r.planned_sessions
          ? {
              id: r.planned_sessions.id,
              name: r.planned_sessions.name,
              exercises: r.planned_sessions.planned_exercises.flatMap((e) => toPlannedExercise(e, ids) ?? []),
            }
          : null,
      }));
    },
  });
}

/**
 * Sets of the given exercises from completed workouts before the local date `before` (newest first),
 * with those workouts: tells whether an exercise is really new, or was only trained long ago.
 */
export function useEarlierSets(slugs: readonly string[], before: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = [...new Set(slugs)].sort().join(',');
  return useQuery({
    queryKey: ['workout', 'earlierSets', user?.id ?? 'anonymous', before, key],
    enabled: !!user && isSupabaseConfigured && key.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<{ sets: workout.SetLog[]; sessions: { id: string; date: string }[] }> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const list = key.split(',').flatMap((slug) => ids.bySlug.get(slug) ?? []);
      if (list.length === 0) return { sets: [], sessions: [] };
      const { data, error } = await supabase
        .from('set_logs')
        .select(`${SET_COLUMNS}, workout_sessions!inner(status, local_date)`)
        .in('exercise_id', list)
        .eq('workout_sessions.status', 'completed')
        .lt('workout_sessions.local_date', before)
        .order('completed_at', { ascending: false })
        .limit(PRIOR_SETS_LIMIT);
      if (error) throw error;
      return {
        sets: data.flatMap((r) => toSetLog(r, ids) ?? []),
        sessions: data.map((r) => ({ id: r.session_id, date: r.workout_sessions.local_date })),
      };
    },
  });
}

const SET_COLUMNS =
  'id, session_id, exercise_id, set_no, load_kg, reps, duration_sec, rir, rpe, is_warmup, completed_at, added_load_kg, side' as const;

type SetRow = Pick<
  Tables<'set_logs'>,
  | 'id'
  | 'session_id'
  | 'exercise_id'
  | 'set_no'
  | 'load_kg'
  | 'reps'
  | 'duration_sec'
  | 'rir'
  | 'rpe'
  | 'is_warmup'
  | 'completed_at'
  | 'added_load_kg'
  | 'side'
>;

function toSetLog(row: SetRow, ids: ExerciseIdMap): workout.SetLog | null {
  const slug = ids.byId.get(row.exercise_id);
  if (!slug) return null;
  return {
    exerciseSlug: slug,
    sessionId: row.session_id,
    setNo: row.set_no,
    loadKg: num(row.load_kg),
    reps: row.reps,
    durationSec: row.duration_sec,
    rir: row.rir,
    rpe: num(row.rpe),
    isWarmup: row.is_warmup,
    completedAt: row.completed_at,
    addedLoadKg: num(row.added_load_kg),
    side: row.side === 'left' || row.side === 'right' ? row.side : 'both',
  };
}

/** Sets of the last `days` days (recovery: 7-day window; volume: current week), the running workout's too. */
export function useRecentSetLogs(days = 8) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.sets(user?.id ?? 'anonymous', days),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<workout.SetLog[]> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const since = new Date(Date.now() - days * 24 * 3_600_000).toISOString();
      // PostgREST caps a response at 1000 rows: page through long ranges (reports load a year).
      const rows: SetRow[] = [];
      for (let from = 0; ; from += SET_PAGE) {
        const { data, error } = await supabase
          .from('set_logs')
          .select(`${SET_COLUMNS}, workout_sessions!inner(status)`)
          // A cancelled workout keeps its sets on the server, but they do not count.
          .neq('workout_sessions.status', 'cancelled')
          .gte('completed_at', since)
          .order('completed_at')
          .order('id')
          .range(from, from + SET_PAGE - 1);
        if (error) throw error;
        rows.push(...data);
        if (data.length < SET_PAGE || rows.length >= SET_MAX_ROWS) break;
      }
      return rows.flatMap((r) => toSetLog(r, ids) ?? []);
    },
  });
}

const SET_PAGE = 1000;
const SET_MAX_ROWS = 20_000;

/** Fetch windows (days) shared by the reports, so nearby ranges reuse one cached query. */
const SET_WINDOWS = [8, 35, 100, 200, 400, 800] as const;

/** Smallest shared window that covers `days` back from today. */
export function setWindowFor(days: number): number {
  return SET_WINDOWS.find((w) => w >= days) ?? 800;
}

/**
 * Training sets for recovery / volume / readiness: server sets when signed in, otherwise the
 * sets logged on this device in preview mode.
 */
export function useTrainingSets(days = 8): { sets: workout.SetLog[]; isLoading: boolean; isError: boolean; refetch: () => void } {
  const canSync = useCanSync();
  const remote = useRecentSetLogs(days);
  const local = useWorkoutStore((s) => s.localHistory);
  if (!canSync) return { sets: local, isLoading: false, isError: false, refetch: () => undefined };
  return {
    sets: remote.data ?? [],
    isLoading: remote.isLoading,
    isError: remote.isError,
    refetch: () => void remote.refetch(),
  };
}

export function useStartWorkoutSession() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      plannedSessionId: string | null;
      equipmentProfileId: string | null;
      readiness: number | null;
      readinessApplied: boolean;
    }): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert({
          user_id: user.id,
          local_date: todayLocal(),
          planned_session_id: input.plannedSessionId,
          equipment_profile_id: input.equipmentProfileId,
          readiness: input.readiness,
          readiness_applied: input.readinessApplied,
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id;
    },
  });
}

export interface LogSetInput {
  sessionId: string;
  slug: string;
  setNo: number;
  loadKg: number | null;
  reps: number;
  rir: number | null;
  completedAt: string;
  addedLoadKg: number | null;
  side: workout.SetSide;
  bands: workout.BandUse[] | null;
}

async function insertSet(qc: QueryClient, userId: string, input: LogSetInput): Promise<string> {
  const ids = await exerciseIds(qc);
  const { data, error } = await supabase
    .from('set_logs')
    .insert({
      session_id: input.sessionId,
      user_id: userId,
      exercise_id: requireId(ids, input.slug),
      set_no: input.setNo,
      load_kg: input.loadKg,
      reps: input.reps,
      rir: input.rir === null ? null : Math.min(5, input.rir),
      completed_at: input.completedAt,
      added_load_kg: input.addedLoadKg,
      side: input.side,
      bands: input.bands ? (input.bands.map((b) => ({ color: b.color, kg_equiv: b.kgEquiv })) as Json) : null,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export function useLogSet() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: LogSetInput): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      return insertSet(qc, user.id, input);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', 'sets'] }),
  });
}

/** Sets on their way, each until its row id is on the device: a session ends after them, so none is sent twice. */
const setUploads = new Set<Promise<void>>();

export function trackSetUpload(upload: Promise<void>): void {
  setUploads.add(upload);
  void upload.finally(() => setUploads.delete(upload));
}

export function useDeleteSetLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertSupabase();
      const { error } = await supabase.from('set_logs').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', 'sets'] }),
  });
}

// ---------------------------------------------------------------------------------------------
// Ending a session (WRK-26). The server ends a forgotten one by itself (close-day), so it may be over
// there while it still runs here.

/** The database turned the row itself down (unknown exercise, bad value): sending it again cannot help. */
function isRefused(error: unknown): boolean {
  const { code, message } = error as { code?: string; message?: string };
  return /^(22|23|42)/.test(code ?? '') || !!message?.startsWith('exercise_not_seeded');
}

/** Ticked sets that never reached the server are saved before the session ends. Any other failure keeps it open. */
async function sendUnsentSets(qc: QueryClient, userId: string, session: ActiveSession): Promise<{ sent: number; refused: number }> {
  const count = { sent: 0, refused: 0 };
  const server = hasUnsentSets(session) ? await fetchServerSession(session.id) : null;
  if (!server) return count;
  // Known by its row from now on: a corrected time must not make it look like a new set.
  for (const { key, completedAt, logId } of lostAnswers(session, server)) {
    useWorkoutStore.getState().setExercises((list) => attachLogId(list, key, completedAt, logId) ?? list);
  }
  for (const { key, slug, setNo, set } of unsentSets(session, server)) {
    const { loadKg, reps, rir, addedLoadKg, side, bands } = set;
    const completedAt = set.completedAt ?? new Date().toISOString();
    try {
      const logId = await insertSet(qc, userId, { sessionId: session.id, slug, setNo, loadKg, reps, rir, completedAt, addedLoadKg, side, bands });
      useWorkoutStore.getState().setExercises((list) => attachLogId(list, key, completedAt, logId) ?? list);
      count.sent += 1;
    } catch (error) {
      if (!isRefused(error)) throw error;
      count.refused += 1;
    }
  }
  return count;
}

/**
 * Ends a session that is open on the server. When it is not any more, `settleEnded` says what counts.
 * `endedAt: null` = at its last set. Resolves `null` when the server has no such session.
 */
async function endServerSession(
  qc: QueryClient,
  userId: string,
  input: {
    sessionId: string;
    status: SessionEnd['status'];
    endedAt: string | null;
    device: ActiveSession | null;
    /** Saved from the review (WRK-46): the times as they ran and as the user keeps them. */
    review?: ReviewWindows;
  }
): Promise<SessionEnd | null> {
  const { sessionId, status, device, review } = input;
  let extra: ReviewRow = device && review ? reviewRow(device, review) : {};
  const { sent, refused } =
    status === 'completed' && device ? await sendUnsentSets(qc, userId, device) : { sent: 0, refused: 0 };
  let endedAt = input.endedAt;
  if (endedAt === null) {
    const open = await fetchServerSession(sessionId);
    if (!open) return null;
    endedAt = lastSetEnd(open);
    extra = { idle_gap_min: gapMinutes((Date.now() - Date.parse(endedAt)) / 60_000) };
  }
  // Before the row: once that is ended, this device may let go of the session and nothing would move them.
  if (device && review && countOutside(tickedSetTimes(device), review.window) > 0) {
    await moveServerSets(sessionId, review.base, review.window);
  }
  const { data, error } = await supabase
    .from('workout_sessions')
    .update({ status, ended_at: endedAt, ...extra })
    .eq('id', sessionId)
    .eq('status', 'in_progress')
    .select('id');
  if (error) throw error;
  if (data.length > 0) return { status, endedAt, by: 'device' };

  const server = await fetchServerSession(sessionId);
  if (!server) return null;
  if (server.status === 'in_progress') throw new Error('session_still_open');
  const end = settleEnded(server, { status, endedAt, sent, corrected: !!review && isCorrected(review) });
  // Letting go of it now would drop sets that exist only here.
  if (status === 'completed' && end.status === 'cancelled' && refused > 0) throw new Error('sets_not_saved');
  if (end.by === 'extended') {
    const { error: wErr } = await supabase
      .from('workout_sessions')
      .update({ status: end.status, ended_at: end.endedAt, ...extra })
      .eq('id', sessionId)
      .eq('status', server.status);
    if (wErr) throw wErr;
  }
  return end;
}

type ReviewRow = Pick<TablesUpdate<'workout_sessions'>, 'local_date' | 'started_at' | 'logged_later' | 'idle_gap_min'>;

/** `workout_sessions.idle_gap_min` holds whole minutes of one day at most. */
const gapMinutes = (min: number) => Math.min(time.MINUTES_PER_DAY, Math.max(0, Math.floor(min)));

/** The review's part of the row: the longest silence as it was, and the start when it was corrected. */
function reviewRow(device: ActiveSession, { base, window }: ReviewWindows): ReviewRow {
  const gap = workout.longestSetGapMin(tickedSetTimes(device), base.endedAt);
  const row: ReviewRow = { idle_gap_min: gap === null ? null : gapMinutes(gap) };
  if (window.startedAt === base.startedAt) return row;
  const day = todayLocal(new Date(window.startedAt));
  return {
    ...row,
    started_at: window.startedAt,
    // It began before midnight after all. A later start stays on the day the session belongs to.
    ...(day < todayLocal(new Date(base.startedAt)) && { local_date: day }),
    ...(becomesLoggedLater(base, window) && { logged_later: true }),
  };
}

/** Saved sets of a session follow its corrected window; those inside it are left alone. */
async function moveServerSets(sessionId: string, from: SessionWindow, to: SessionWindow): Promise<void> {
  const { data: sets, error } = await supabase.from('set_logs').select('id, completed_at').eq('session_id', sessionId);
  if (error) throw error;
  const moved = moveSetTimes(
    sets.map((s) => s.completed_at),
    from,
    to
  );
  const results = await Promise.all(
    sets.flatMap(({ id, completed_at }, i) =>
      Date.parse(completed_at) === Date.parse(moved[i]!) ? [] : [supabase.from('set_logs').update({ completed_at: moved[i]! }).eq('id', id)]
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

/** A → B → C moves on after session `index`. `onlyIfDue`: not when the program is past that session already. */
async function advanceProgram(program: { id: string; index: number; count: number; onlyIfDue: boolean }): Promise<void> {
  const move = supabase
    .from('programs')
    .update({ next_rotation_index: workout.advanceRotation(program.index, program.count) })
    .eq('id', program.id);
  const { error } = await (program.onlyIfDue ? move.eq('next_rotation_index', program.index) : move);
  if (error) throw error;
}

/** Saves (`completed`) or cancels the running session. Resolves how it really ended. */
export function useFinishWorkoutSession() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationKey: ENDING_SESSION,
    mutationFn: async (input: { status: SessionEnd['status']; endedAt: string; review?: ReviewWindows }): Promise<SessionEnd> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      await Promise.allSettled([...setUploads]);
      const session = useWorkoutStore.getState().active;
      if (!session) throw new Error('no_running_session');
      const { status, endedAt, review } = input;
      const ended = await endServerSession(qc, user.id, {
        status,
        endedAt,
        sessionId: session.id,
        device: session,
        review,
      });
      const end = ended ?? { status, endedAt, by: 'device' as const };
      const { programId, rotationIndex, rotationCount } = session;
      if (end.status === 'completed' && end.by !== 'server' && programId && rotationIndex !== null && rotationCount) {
        await advanceProgram({ id: programId, index: rotationIndex, count: rotationCount, onlyIfDue: end.by === 'extended' });
      }
      return end;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: workoutKeys.all }),
  });
}

// ---------------------------------------------------------------------------------------------
// Past sessions & time edits (WRK-26): "Ghi buổi đã tập", "Sửa thời gian", forgotten sessions.
// Date maths lives in ./pastLog (tested); these hooks only read / write Supabase.

export interface SessionMeta {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  status: string;
  loggedLater: boolean;
}

/** Date, times, status and the "Ghi bù" flag of one server session. */
export function useSessionMeta(sessionId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workout', 'sessionMeta', user?.id ?? 'anonymous', sessionId ?? ''] as const,
    enabled: !!user && isSupabaseConfigured && isServerSessionId(sessionId),
    queryFn: async (): Promise<SessionMeta | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, started_at, ended_at, status, logged_later')
        .eq('id', sessionId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        localDate: data.local_date,
        startedAt: data.started_at,
        endedAt: data.ended_at,
        status: data.status,
        loggedLater: data.logged_later,
      };
    },
  });
}

export interface DaySession extends OtherSession {
  status: string;
  plannedName: string | null;
}

/** Sessions (not cancelled) dated the day before → the day after `localDate`: overlap checks. */
export function useSessionsAround(localDate: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workout', 'sessionsAround', user?.id ?? 'anonymous', localDate ?? ''] as const,
    enabled: !!user && isSupabaseConfigured && !!localDate,
    queryFn: async (): Promise<DaySession[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, started_at, ended_at, status, planned_sessions(name)')
        .gte('local_date', time.addDays(localDate!, -1))
        .lte('local_date', time.addDays(localDate!, 1))
        .neq('status', 'cancelled');
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        startedAt: r.started_at,
        endedAt: r.ended_at ?? r.started_at,
        status: r.status,
        plannedName: r.planned_sessions?.name ?? null,
      }));
    },
  });
}

export interface PastSetInput {
  slug: string;
  loadKg: number | null;
  reps: number;
}

export interface LogPastWorkoutInput {
  localDate: string;
  window: SessionWindow;
  plannedSessionId: string | null;
  equipmentProfileId: string | null;
  sessionRpe: number | null;
  note: string | null;
  /** In session order; may be empty ("Ghi nhanh": sets added later). */
  sets: readonly PastSetInput[];
}

/**
 * Saves a finished session logged after the fact: chosen date and window, `logged_later`, then its
 * sets with completion times spread inside the window (so stats and recovery keep them in the
 * session). Removes the session again when the sets cannot be written. Resolves the session id.
 */
export function useLogPastWorkout() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: LogPastWorkoutInput): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const ids = await exerciseIds(qc);
      const { data: session, error } = await supabase
        .from('workout_sessions')
        .insert({
          user_id: user.id,
          local_date: input.localDate,
          started_at: input.window.startedAt,
          ended_at: input.window.endedAt,
          planned_session_id: input.plannedSessionId,
          equipment_profile_id: input.equipmentProfileId,
          status: 'completed',
          logged_later: true,
          session_rpe: input.sessionRpe,
          note: input.note,
        })
        .select('id')
        .single();
      if (error) throw error;
      if (input.sets.length === 0) return session.id;
      const times = spreadSetTimes(input.window, input.sets.length);
      const setNo = new Map<string, number>();
      const rows: TablesInsert<'set_logs'>[] = input.sets.map((s, i) => {
        const n = (setNo.get(s.slug) ?? 0) + 1;
        setNo.set(s.slug, n);
        return {
          session_id: session.id,
          user_id: user.id,
          exercise_id: requireId(ids, s.slug),
          set_no: n,
          load_kg: s.loadKg,
          reps: s.reps,
          completed_at: times[i]!,
        };
      });
      const { error: sErr } = await supabase.from('set_logs').insert(rows);
      if (sErr) {
        await supabase.from('workout_sessions').delete().eq('id', session.id);
        throw sErr;
      }
      return session.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: workoutKeys.all }),
  });
}

export interface UpdateSessionTimeInput {
  sessionId: string;
  localDate: string;
  /** Window saved now (sets are moved from it). */
  from: SessionWindow;
  to: SessionWindow;
  /** Keep / turn on the "Ghi bù" label. */
  loggedLater: boolean;
}

/**
 * "Đổi bài" of a finished session (WRK-39): every set of `from` in that session is moved to `to` in
 * one update. History, records, recovery and volume are computed from the sets, so they follow.
 */
export function useReplaceSessionExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { sessionId: string; from: string; to: string }): Promise<void> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const { data, error } = await supabase
        .from('set_logs')
        .update({ exercise_id: requireId(ids, input.to) })
        .eq('session_id', input.sessionId)
        .eq('exercise_id', requireId(ids, input.from))
        .select('id');
      if (error) throw error;
      if (data.length === 0) throw new Error('no_sets');
    },
    onSuccess: (_void, input) => {
      // The summary prefers the device copy of a finished session: change it as well.
      useWorkoutStore.setState((s) => ({
        finished: s.finished.map((f) => (f.id === input.sessionId ? swapInFinished(f, input.from, input.to) : f)),
      }));
      return qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

/**
 * "Sửa thời gian" of a finished session: new date, start and end, and every set moved with it
 * (`moveSetTimes`) so stats keep the sets inside the session. Rejects (`invalid_time`) a day older
 * than 30 days or a session ending in the future. A copy of the session kept on this device for
 * its summary is moved too.
 */
export function useUpdateSessionTime() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateSessionTimeInput): Promise<void> => {
      assertSupabase();
      const now = Date.now();
      const today = todayLocal(new Date(now));
      if (
        time.compareDates(input.localDate, time.addDays(today, -PAST_LOG_MAX_DAYS)) < 0 ||
        Date.parse(input.to.endedAt) > now + 60_000 ||
        Date.parse(input.to.endedAt) < Date.parse(input.to.startedAt)
      ) {
        throw new Error('invalid_time');
      }
      const { error } = await supabase
        .from('workout_sessions')
        .update({
          local_date: input.localDate,
          started_at: input.to.startedAt,
          ended_at: input.to.endedAt,
          logged_later: input.loggedLater,
        })
        .eq('id', input.sessionId);
      if (error) throw error;
      await moveServerSets(input.sessionId, input.from, input.to);
    },
    onSuccess: (_void, input) => {
      // The summary prefers the device copy of a finished session: move it as well.
      useWorkoutStore.setState((s) => ({
        finished: s.finished.map((f) => (f.id === input.sessionId ? moveFinished(f, input.from, input.to) : f)),
      }));
      return qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

/** The rotation program of a session ended from the stale card moves on, if that session was the one due. */
async function advanceAfterStale(sessionId: string): Promise<void> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('planned_sessions(rotation_index, programs(id, status, schedule_mode, planned_sessions(rotation_index)))')
    .eq('id', sessionId)
    .single();
  if (error) throw error;
  const index = data.planned_sessions?.rotation_index ?? null;
  const program = data.planned_sessions?.programs;
  if (index === null || program?.status !== 'active' || program.schedule_mode !== 'rotation') return;
  const count = new Set(program.planned_sessions.flatMap((s) => s.rotation_index ?? [])).size;
  await advanceProgram({ id: program.id, index, count, onlyIfDue: true });
}

/**
 * Closes a session left "in progress" on an earlier day: `completed` ends it at its last set
 * (`cancelled` too, at the same time), so it does not count days of "duration". Clears it from
 * this device when it is the running session.
 */
export function useCloseStaleSession() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationKey: ENDING_SESSION,
    mutationFn: async ({ sessionId, status }: { sessionId: string; status: SessionEnd['status'] }): Promise<void> => {
      await Promise.allSettled([...setUploads]);
      const { active } = useWorkoutStore.getState();
      const device = active?.id === sessionId ? active : null;
      let end: SessionEnd | null = null;
      if (isServerSessionId(sessionId)) {
        if (!user) throw new Error('not_signed_in');
        assertSupabase();
        end = await endServerSession(qc, user.id, { sessionId, status, endedAt: null, device });
        if (!end) throw new Error('session_not_found');
        if (end.status === 'completed') await advanceAfterStale(sessionId);
      } else if (device) {
        const setTimes = device.exercises.flatMap((e) => e.sets.flatMap((s) => (s.done && s.completedAt ? [s.completedAt] : [])));
        end = { status, endedAt: workout.sessionEndTime(device.startedAt, setTimes), by: 'device' };
      }
      if (device && end) leaveSession(device, end);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: workoutKeys.all }),
  });
}

// ---------------------------------------------------------------------------------------------
// Records & history (WRK-07, exercise detail)

const RECORD_KINDS: readonly string[] = ['max_load', 'est_1rm', 'max_reps', 'max_time'];
const RECORD_HISTORY_LIMIT = 100;

export interface PersonalRecord {
  id: string;
  slug: string;
  kind: workout.PersonalRecordKind;
  value: number;
  achievedAt: string;
}

/** Values that beat an earlier one, newest first. The first value of an exercise is only its starting point. */
export function usePersonalRecords() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.recordHistory(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<PersonalRecord[]> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const { data, error } = await supabase
        .from('personal_records')
        .select('id, exercise_id, kind, value, achieved_at')
        .eq('is_first', false)
        .in('kind', RECORD_KINDS)
        .order('achieved_at', { ascending: false })
        .limit(RECORD_HISTORY_LIMIT);
      if (error) throw error;
      return data.flatMap((r) => {
        const slug = ids.byId.get(r.exercise_id);
        return slug
          ? [{ id: r.id, slug, kind: r.kind as workout.PersonalRecordKind, value: Number(r.value), achievedAt: r.achieved_at }]
          : [];
      });
    },
  });
}

/** Previous bests from the server-written `personal_records` (read-only). */
export function usePersonalBests(slug: string | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.records(user?.id ?? 'anonymous', slug ?? ''),
    enabled: !!user && isSupabaseConfigured && !!slug,
    queryFn: async (): Promise<workout.PersonalBests> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const id = ids.bySlug.get(slug!);
      if (!id) return {};
      const { data, error } = await supabase.from('personal_records').select('kind, value').eq('exercise_id', id);
      if (error) throw error;
      const out: workout.PersonalBests = {};
      for (const r of data) {
        const kind = r.kind as workout.PersonalRecordKind;
        if (kind === 'max_load' || kind === 'est_1rm' || kind === 'max_reps' || kind === 'max_time') {
          out[kind] = Math.max(out[kind] ?? 0, Number(r.value));
        }
      }
      return out;
    },
  });
}

export interface HistoryEntry {
  sessionId: string;
  date: string;
  sets: { loadKg: number | null; reps: number | null }[];
}

/** Last sessions of one exercise (newest first) + its latest sets (over a year of them) as core logs. */
export function useExerciseHistory(slug: string | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.history(user?.id ?? 'anonymous', slug ?? ''),
    enabled: !!user && isSupabaseConfigured && !!slug,
    queryFn: async (): Promise<{ entries: HistoryEntry[]; logs: workout.SetLog[] }> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const id = ids.bySlug.get(slug!);
      if (!id) return { entries: [], logs: [] };
      const { data, error } = await supabase
        .from('set_logs')
        .select(`${SET_COLUMNS}, workout_sessions!inner(status)`)
        .eq('exercise_id', id)
        // A cancelled workout does not count in the history.
        .neq('workout_sessions.status', 'cancelled')
        .order('completed_at', { ascending: false })
        .limit(SET_PAGE);
      if (error) throw error;
      const logs = data.flatMap((r) => toSetLog(r, ids) ?? []);
      const bySession = new Map<string, HistoryEntry>();
      for (const r of data) {
        const entry = bySession.get(r.session_id) ?? { sessionId: r.session_id, date: r.completed_at, sets: [] };
        entry.sets.unshift({ loadKg: num(r.load_kg), reps: r.reps });
        bySession.set(r.session_id, entry);
      }
      return { entries: [...bySession.values()].slice(0, 5), logs };
    },
  });
}

/** Sets of one exercise for its history: server sets when signed in, else the ones on this device. */
export function useExerciseLogs(slug: string | undefined): { logs: readonly workout.SetLog[]; isLoading: boolean; isError: boolean; refetch: () => void } {
  const canSync = useCanSync();
  const remote = useExerciseHistory(slug);
  const local = useWorkoutStore((s) => s.localHistory);
  if (!canSync) return { logs: local.filter((s) => s.exerciseSlug === slug), isLoading: false, isError: false, refetch: () => undefined };
  return { logs: remote.data?.logs ?? NO_SETS, isLoading: remote.isLoading, isError: remote.isError, refetch: () => void remote.refetch() };
}

const NO_SETS: readonly workout.SetLog[] = [];

/** Last used load per exercise (from recent sets) – seeds the first set of a new session. */
export function lastLoadBySlug(sets: readonly workout.SetLog[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) if (!s.isWarmup && s.loadKg != null && s.loadKg > 0) out[s.exerciseSlug] = s.loadKg;
  return out;
}

export interface ExerciseContent {
  stepsVi: string[];
  stepsEn: string[];
  tipsVi: string[];
  tipsEn: string[];
  /** Public URL of the primary licensed media (exercise-media bucket), if any. */
  mediaUrl: string | null;
}

/** Guide steps / tips / media of one exercise from the catalog (read-only). */
export function useExerciseContent(slug: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workout', 'content', slug ?? ''],
    enabled: !!user && isSupabaseConfigured && !!slug,
    staleTime: Infinity,
    queryFn: async (): Promise<ExerciseContent | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('exercises')
        .select('steps_vi, steps_en, tips_vi, tips_en, exercise_media(storage_path, is_primary)')
        .eq('slug', slug!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const media = data.exercise_media.find((m) => m.is_primary) ?? data.exercise_media[0];
      return {
        stepsVi: data.steps_vi,
        stepsEn: data.steps_en,
        tipsVi: data.tips_vi,
        tipsEn: data.tips_en,
        mediaUrl: media ? supabase.storage.from('exercise-media').getPublicUrl(media.storage_path).data.publicUrl : null,
      };
    },
  });
}

/** Latest logged body weight (kg) – special loads (WRK-19) use it for bodyweight moves. */
export function useLatestBodyweight() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workout', 'bodyweight', user?.id ?? 'anonymous'],
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<number | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('value')
        .eq('type', 'weight')
        .order('start_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return num(data?.value);
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Readiness inputs (WRK-06)

export interface ReadinessData {
  sleepQuality: number | null;
  sleepMin: number | null;
  kcalYesterday: number | null;
  kcalTargetYesterday: number | null;
  restingHr: number | null;
}

export function useReadinessData(today: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.readiness(user?.id ?? 'anonymous', today),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<ReadinessData> => {
      assertSupabase();
      const yesterday = time.addDays(today, -1);
      const { data, error } = await supabase
        .from('daily_summaries')
        .select('local_date, sleep_quality, sleep_min, kcal_in, kcal_target, resting_hr')
        .in('local_date', [yesterday, today]);
      if (error) throw error;
      const t = data.find((r) => r.local_date === today);
      const y = data.find((r) => r.local_date === yesterday);
      return {
        sleepQuality: t?.sleep_quality ?? null,
        sleepMin: t?.sleep_min ?? null,
        kcalYesterday: num(y?.kcal_in) || null, // 0 = nothing logged
        kcalTargetYesterday: y?.kcal_target ?? null,
        restingHr: t?.resting_hr ?? null,
      };
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Workout summary (screen 65 · WRK-04 / WRK-07) – read-only

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a `workout_sessions.id` (preview sessions use `local-…`). */
export const isServerSessionId = (id: string | null | undefined): id is string => !!id && UUID_RE.test(id);

export interface SessionDetail {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  status: string;
  plannedSessionId: string | null;
  /** Name of the planned session; null for a quick session. */
  plannedName: string | null;
  profileKind: workout.EquipmentProfileKind | null;
  sets: workout.SetLog[];
}

/** One session with its sets (a past session opened from history, or after a reload elsewhere). */
export function useWorkoutSessionDetail(sessionId: string | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.session(user?.id ?? 'anonymous', sessionId ?? ''),
    enabled: !!user && isSupabaseConfigured && isServerSessionId(sessionId),
    queryFn: async (): Promise<SessionDetail | null> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const { data, error } = await supabase
        .from('workout_sessions')
        .select(
          'id, local_date, started_at, ended_at, status, planned_session_id, planned_sessions(name), equipment_profiles(kind), set_logs(id, session_id, exercise_id, set_no, load_kg, reps, duration_sec, rir, rpe, is_warmup, completed_at, added_load_kg, side)'
        )
        .eq('id', sessionId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const kind = kindSchema.safeParse(data.equipment_profiles?.kind);
      return {
        id: data.id,
        localDate: data.local_date,
        startedAt: data.started_at,
        endedAt: data.ended_at,
        status: data.status,
        plannedSessionId: data.planned_session_id,
        plannedName: data.planned_sessions?.name ?? null,
        profileKind: kind.success ? kind.data : null,
        sets: data.set_logs
          .flatMap((r) => toSetLog(r, ids) ?? [])
          .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)),
      };
    },
  });
}

/** Earlier sets read for PR comparison (newest first); older bests come from `personal_records`. */
const PRIOR_SETS_LIMIT = 1000;

/**
 * WRK-07: bests per exercise from before `beforeIso` – earlier `set_logs` (not of cancelled workouts)
 * plus any server-written `personal_records` – so the summary can tell which sets are new records.
 */
export function usePriorBests(slugs: readonly string[], beforeIso: string | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = [...new Set(slugs)].sort().join(',');
  return useQuery({
    queryKey: workoutKeys.priorBests(user?.id ?? 'anonymous', beforeIso ?? '', key),
    enabled: !!user && isSupabaseConfigured && !!beforeIso && key.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, workout.PersonalBests>> => {
      assertSupabase();
      const ids = await exerciseIds(qc);
      const exerciseIdList = key.split(',').flatMap((slug) => ids.bySlug.get(slug) ?? []);
      if (exerciseIdList.length === 0) return {};
      const [logs, records] = await Promise.all([
        supabase
          .from('set_logs')
          .select(`${SET_COLUMNS}, workout_sessions!inner(status)`)
          .neq('workout_sessions.status', 'cancelled')
          .eq('user_id', user!.id)
          .in('exercise_id', exerciseIdList)
          .lt('completed_at', beforeIso!)
          .order('completed_at', { ascending: false })
          .limit(PRIOR_SETS_LIMIT),
        supabase
          .from('personal_records')
          .select('exercise_id, kind, value')
          .eq('user_id', user!.id)
          .in('exercise_id', exerciseIdList)
          .lt('achieved_at', beforeIso!),
      ]);
      if (logs.error) throw logs.error;
      if (records.error) throw records.error;
      const fromRecords: Record<string, workout.PersonalBests> = {};
      for (const r of records.data) {
        const slug = ids.byId.get(r.exercise_id);
        if (!slug || !RECORD_KINDS.includes(r.kind)) continue;
        const kind = r.kind as workout.PersonalRecordKind;
        const bests = (fromRecords[slug] ??= {});
        bests[kind] = Math.max(bests[kind] ?? 0, Number(r.value));
      }
      return mergeBests(bestsFromHistory(logs.data.flatMap((r) => toSetLog(r, ids) ?? [])), fromRecords);
    },
  });
}

export interface PreviousSession {
  id: string;
  startedAt: string;
  totals: SessionTotals;
}

/** Latest completed server session of the same kind before `current` (stat deltas on the summary). */
export function usePreviousServerSession(current: ComparableRef | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.previous(user?.id ?? 'anonymous', current?.id ?? ''),
    enabled: !!user && isSupabaseConfigured && !!current && isServerSessionId(current.id),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PreviousSession | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, started_at, ended_at, planned_session_id, planned_sessions(name), set_logs(load_kg, reps, added_load_kg, is_warmup)')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .lt('started_at', current!.startedAt)
        .order('started_at', { ascending: false })
        .limit(12);
      if (error) throw error;
      // An empty session is nothing to compare with.
      const refs = data.filter((r) => r.set_logs.length > 0).map((r) => ({
        id: r.id,
        startedAt: r.started_at,
        plannedSessionId: r.planned_session_id,
        title: r.planned_sessions?.name ?? '',
        row: r,
      }));
      const match = previousComparable(refs, current!);
      if (!match) return null;
      const sets = match.row.set_logs.map((s) => ({
        loadKg: num(s.load_kg),
        reps: s.reps,
        addedLoadKg: num(s.added_load_kg),
        isWarmup: s.is_warmup,
      }));
      return { id: match.id, startedAt: match.startedAt, totals: totalsOf(match.startedAt, match.row.ended_at, sets) };
    },
  });
}

export interface DayScore {
  total: number;
  trainingPts: number;
  /** `incomplete`: no food was logged, so the day has no score. */
  result: coach.DayResult;
}

/** The closed day's score (server-written by close-day); null until the day is closed. */
export function useDayScore(localDate: string | undefined, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workoutKeys.dayScore(user?.id ?? 'anonymous', localDate ?? ''),
    enabled: enabled && !!user && isSupabaseConfigured && !!localDate,
    queryFn: async (): Promise<DayScore | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('daily_scores')
        .select('total, training_pts, result')
        .eq('user_id', user!.id)
        .eq('local_date', localDate!)
        .maybeSingle();
      if (error) throw error;
      return data ? { total: data.total, trainingPts: data.training_pts, result: data.result as coach.DayResult } : null;
    },
  });
}
