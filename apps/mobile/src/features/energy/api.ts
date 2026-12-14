import type { health } from '@aurafit/core';
import { useQuery } from '@tanstack/react-query';

import { parseExplanation } from '@/features/nutrition/api';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { stepsOfDay } from './move';
import { parseSurveyTraining, type GymSessionRow, type PlannedProgram, type SurveyTraining, type TargetRowLite } from './energyRows';

/**
 * Range reads of the energy hooks (HLT-08). Each key starts with the module whose mutations change
 * the data ('nutrition' targets, 'workout' sessions / program, 'health' samples), so the existing
 * invalidations (`['nutrition']`, `['workout']`, `['health']`) refresh them too. One query per
 * table and range – never one per day.
 */
export const energyKeys = {
  targets: (uid: string, from: string, to: string) => ['nutrition', 'energy-targets', uid, from, to] as const,
  gymSessions: (uid: string, from: string, to: string) => ['workout', 'energy-sessions', uid, from, to] as const,
  plannedWeek: (uid: string) => ['workout', 'energy-plan', uid] as const,
  activeRaw: (uid: string, from: string, to: string) => ['health', 'energy-active', uid, from, to] as const,
  steps: (uid: string, day: string) => ['health', 'energy-steps', uid, day] as const,
};

const TARGET_COLUMNS = 'effective_from, created_at, kcal, tdee_kcal, explanation' as const;

type TargetRow = { effective_from: string; created_at: string; kcal: number; tdee_kcal: number | null; explanation: unknown };

const toLite = (r: TargetRow): TargetRowLite => {
  const x = parseExplanation(r.explanation);
  const tdee = r.tdee_kcal ?? x.newTdeeKcal ?? x.tdeeKcal ?? null;
  return {
    effectiveFrom: r.effective_from,
    createdAt: r.created_at,
    kcal: Number(r.kcal),
    tdeeKcal: tdee != null && Number.isFinite(Number(tdee)) && Number(tdee) > 0 ? Math.round(Number(tdee)) : null,
  };
};

/** Target rows that start inside [from, to] plus the one in force on `from`. */
export function useTargetHistory(from: string, to: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: energyKeys.targets(user?.id ?? 'anonymous', from, to),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<TargetRowLite[]> => {
      assertSupabase();
      const [inside, before] = await Promise.all([
        supabase
          .from('nutrition_targets')
          .select(TARGET_COLUMNS)
          .eq('user_id', user!.id)
          .gte('effective_from', from)
          .lte('effective_from', to)
          .order('effective_from', { ascending: true }),
        supabase
          .from('nutrition_targets')
          .select(TARGET_COLUMNS)
          .eq('user_id', user!.id)
          .lt('effective_from', from)
          .order('effective_from', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1),
      ]);
      if (inside.error) throw inside.error;
      if (before.error) throw before.error;
      return [...(before.data ?? []), ...(inside.data ?? [])].map(toLite);
    },
  });
}

/** Finished weights sessions with `local_date` in [from, to] (FR-3). */
export function useGymSessions(from: string, to: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: energyKeys.gymSessions(user?.id ?? 'anonymous', from, to),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<GymSessionRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, local_date, started_at, ended_at')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .gte('local_date', from)
        .lte('local_date', to)
        .order('started_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id, localDate: r.local_date, startedAt: r.started_at, endedAt: r.ended_at }));
    },
  });
}

/**
 * Raw device active-energy samples for days the server has not closed yet (today, yesterday):
 * `daily_summaries.active_kcal` only exists after close-day. Disabled when `from` > `to`.
 */
export function useRecentActiveEnergy(from: string, to: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: energyKeys.activeRaw(user?.id ?? 'anonymous', from, to),
    enabled: !!user && isSupabaseConfigured && from <= to,
    queryFn: async (): Promise<health.HealthSample[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('health_samples')
        .select('type, value, unit, start_at, local_date, source, source_id')
        .eq('user_id', user!.id)
        .eq('type', 'active_energy')
        .neq('source', 'manual')
        .gte('local_date', from)
        .lte('local_date', to);
      if (error) throw error;
      return (data ?? []).map((r) => ({
        type: 'active_energy',
        value: Number(r.value),
        unit: 'kcal',
        start_at: r.start_at,
        local_date: r.local_date,
        source: r.source as health.HealthSource,
        source_id: r.source_id,
      }));
    },
  });
}

/**
 * Steps of one day (movement target): the closed day's `daily_summaries.steps` and the raw step
 * samples of that day (today is only in the samples). See `stepsOfDay`.
 */
export function useDaySteps(day: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: energyKeys.steps(user?.id ?? 'anonymous', day),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<number | null> => {
      assertSupabase();
      const [summary, samples] = await Promise.all([
        supabase.from('daily_summaries').select('steps').eq('user_id', user!.id).eq('local_date', day).maybeSingle(),
        supabase
          .from('health_samples')
          .select('type, value, unit, start_at, local_date, source, source_id')
          .eq('user_id', user!.id)
          .eq('type', 'steps')
          .eq('local_date', day),
      ]);
      if (summary.error) throw summary.error;
      if (samples.error) throw samples.error;
      return stepsOfDay(
        summary.data?.steps ?? null,
        (samples.data ?? []).map((r) => ({
          type: 'steps',
          value: Number(r.value),
          unit: 'count',
          start_at: r.start_at,
          local_date: r.local_date,
          source: r.source as health.HealthSource,
          source_id: r.source_id,
        })),
      );
    },
  });
}

/** The planned training week: active program (days, minutes) and the last survey's training answer. */
export function usePlannedTraining() {
  const { user } = useAuth();
  return useQuery({
    queryKey: energyKeys.plannedWeek(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<{ program: PlannedProgram | null; survey: SurveyTraining | null }> => {
      assertSupabase();
      const [program, survey] = await Promise.all([
        supabase
          .from('programs')
          .select('days_per_week, session_minutes')
          .eq('user_id', user!.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('survey_responses')
          .select('answers')
          .eq('user_id', user!.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (program.error) throw program.error;
      // The survey answer only refines the fallback: a read error must not hide the day's numbers.
      return {
        program: program.data ? { daysPerWeek: program.data.days_per_week, sessionMinutes: program.data.session_minutes } : null,
        survey: survey.error ? null : parseSurveyTraining(survey.data?.answers),
      };
    },
  });
}
