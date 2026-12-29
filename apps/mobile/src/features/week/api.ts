import { coach, time } from '@aurafit/core';
import type { Tables } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isMissingBackend } from '@/features/account/errors';
import { toJsonValue } from '@/features/coach/lib/json';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { FACT_SAMPLE_TYPES, type MealFactRow, type SampleFactRow, type TargetFactRow } from './facts';
import type { MeetingChoice } from './meeting';

/**
 * Rows behind the week: what was logged (`useWeekLogs`), the goal history (where the 12 weeks start),
 * the tasks of a week (`weekly_plans`), finished meetings (`weekly_meetings`) and what the user said
 * about a day's food log (`intake_day_marks`). A server without the new tables yet reads as "nothing
 * saved", never as an error.
 */
export const weekKeys = {
  all: ['week'] as const,
  plans: (uid: string) => ['week', 'plans', uid] as const,
  meetings: (uid: string) => ['week', 'meetings', uid] as const,
  marks: (uid: string, from: string, to: string) => ['week', 'marks', uid, from, to] as const,
  // Under the prefixes every food / health change already refreshes.
  meals: (uid: string, from: string, to: string) => ['nutrition', 'week-facts', uid, from, to] as const,
  targets: (uid: string) => ['nutrition', 'week-targets', uid] as const,
  goals: (uid: string) => ['nutrition', 'goal-starts', uid] as const,
  samples: (uid: string, from: string, to: string) => ['health', 'week-facts', uid, from, to] as const,
};

/** PostgREST returns at most 1,000 rows: a long range is read page by page. */
const PAGE = 1000;
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

function useUser() {
  const { user } = useAuth();
  return { uid: user?.id ?? 'anonymous', signedIn: !!user && isSupabaseConfigured };
}

/** Food and health rows of `from` … `to`, live (late entries included). */
export function useWeekLogs(from: string, to: string, enabled = true) {
  const { uid, signedIn } = useUser();
  const meals = useQuery({
    queryKey: weekKeys.meals(uid, from, to),
    enabled: enabled && signedIn,
    queryFn: (): Promise<MealFactRow[]> => {
      assertSupabase();
      return allRows((a, b) =>
        supabase
          .from('meal_entries')
          .select('local_date, meal_slot, meal_items(kcal, protein_g, fiber_g)')
          .eq('user_id', uid)
          .gte('local_date', from)
          .lte('local_date', to)
          .order('local_date')
          .order('id')
          .range(a, b),
      );
    },
  });
  const samples = useQuery({
    queryKey: weekKeys.samples(uid, from, to),
    enabled: enabled && signedIn,
    queryFn: (): Promise<SampleFactRow[]> => {
      assertSupabase();
      return allRows((a, b) =>
        supabase
          .from('health_samples')
          .select('local_date, type, value, start_at, source, created_at, metadata')
          .eq('user_id', uid)
          .in('type', [...FACT_SAMPLE_TYPES])
          .gte('local_date', from)
          .lte('local_date', to)
          .order('local_date')
          .order('id')
          .range(a, b),
      );
    },
  });
  return { meals, samples };
}

/** Daily targets the user has had, newest first (also one that starts tomorrow). */
export function useTargetRows() {
  const { uid, signedIn } = useUser();
  return useQuery({
    queryKey: weekKeys.targets(uid),
    enabled: signedIn,
    queryFn: async (): Promise<TargetFactRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('nutrition_targets')
        .select('effective_from, kcal, protein_g')
        .eq('user_id', uid)
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(PAGE);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Every saved goal: `coach.planStart` finds the first day of the goal in use. */
export function useGoalStarts() {
  const { uid, signedIn } = useUser();
  return useQuery({
    queryKey: weekKeys.goals(uid),
    enabled: signedIn,
    queryFn: async (): Promise<coach.GoalStart[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('goals')
        .select('goal_type, effective_from, created_at')
        .eq('user_id', uid)
        .order('effective_from', { ascending: false })
        .limit(PAGE);
      if (error) throw error;
      return (data ?? []).map((g) => ({ goalType: g.goal_type, effectiveFrom: g.effective_from, createdAt: g.created_at }));
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Tasks of a week

export interface WeeklyPlanRow {
  weekStart: string;
  tasks: coach.WeeklyTask[];
}

/** Weeks the user chose tasks for, newest first. */
export function useWeeklyPlans() {
  const { uid, signedIn } = useUser();
  return useQuery({
    queryKey: weekKeys.plans(uid),
    enabled: signedIn,
    queryFn: async (): Promise<WeeklyPlanRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('weekly_plans')
        .select('week_start, tasks')
        .eq('user_id', uid)
        .order('week_start', { ascending: false })
        .limit(60);
      if (error && isMissingBackend(error)) return [];
      if (error) throw error;
      return (data ?? []).flatMap((r) => {
        const tasks = coach.parseWeeklyTasks(r.tasks);
        return tasks ? [{ weekStart: r.week_start, tasks }] : [];
      });
    },
  });
}

/** Saves the tasks of one week; shown right away and put back when the server refuses. */
export function useSaveWeekTasks() {
  const qc = useQueryClient();
  const { uid, signedIn } = useUser();
  const key = weekKeys.plans(uid);
  return useMutation({
    mutationFn: async ({ weekStart, tasks }: WeeklyPlanRow) => {
      assertSupabase();
      if (!signedIn) throw new Error('not_signed_in');
      const { error } = await supabase
        .from('weekly_plans')
        .upsert({ user_id: uid, week_start: weekStart, tasks: toJsonValue(tasks), source: 'edit' });
      if (error) throw error;
    },
    onMutate: async (row) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<WeeklyPlanRow[]>(key);
      qc.setQueryData<WeeklyPlanRow[]>(key, (rows) =>
        [row, ...(rows ?? []).filter((r) => r.weekStart !== row.weekStart)].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
      );
      return { before };
    },
    onError: (_e, _row, ctx) => qc.setQueryData(key, ctx?.before),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

// ---------------------------------------------------------------------------------------------
// The weekly meeting

export type MeetingRow = Tables<'weekly_meetings'>;

/** Finished meetings, newest first; `null` = the server does not have them yet. */
export function useMeetings() {
  const { uid, signedIn } = useUser();
  return useQuery({
    queryKey: weekKeys.meetings(uid),
    enabled: signedIn,
    queryFn: async (): Promise<MeetingRow[] | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('weekly_meetings')
        .select('*')
        .eq('user_id', uid)
        .order('week_start', { ascending: false })
        .limit(200);
      if (error && isMissingBackend(error)) return null;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Ends a meeting: next week's tasks first, so a finished meeting always has them. Safe to repeat. */
export function useSaveMeeting() {
  const qc = useQueryClient();
  const { uid, signedIn } = useUser();
  return useMutation({
    mutationFn: async (input: {
      /** Monday of the week looked back on. */
      weekStart: string;
      choice: MeetingChoice;
      finding: coach.WeekFindingCode | null;
      findingAnswer: 'yes' | 'no' | null;
      /** The numbers shown, so the meeting reads the same later (≤ 4 KB). */
      facts: object;
      nextTasks: readonly coach.WeeklyTask[];
    }) => {
      assertSupabase();
      if (!signedIn) throw new Error('not_signed_in');
      const plan = await supabase.from('weekly_plans').upsert({
        user_id: uid,
        week_start: time.addDays(input.weekStart, 7),
        tasks: toJsonValue(input.nextTasks),
        source: 'meeting',
      });
      if (plan.error) throw plan.error;
      const meeting = await supabase.from('weekly_meetings').upsert({
        user_id: uid,
        week_start: input.weekStart,
        choice: input.choice,
        finding: input.finding,
        finding_answer: input.finding ? input.findingAnswer : null,
        facts: toJsonValue(input.facts),
      });
      if (meeting.error) throw meeting.error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: weekKeys.all }),
  });
}

/**
 * Asks the server for this week's calorie review now (HLT-03), after the days of the week were
 * answered in the meeting. Only the server measures and proposes; the meeting goes on without it.
 */
export function useRunWeekReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (weekEnd: string) => {
      assertSupabase();
      const { error } = await supabase.functions.invoke('weekly-review', { body: { action: 'review', week_end: weekEnd } });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['plan', 'review'] }),
  });
}

// ---------------------------------------------------------------------------------------------
// What the user said about a day's food log

export type IntakeMarks = Readonly<Record<string, coach.IntakeMark>>;

/** Only for the calorie estimate and the weekly averages, never for the score or the streak. */
export function useIntakeMarks(from: string, to: string, enabled = true) {
  const { uid, signedIn } = useUser();
  return useQuery({
    queryKey: weekKeys.marks(uid, from, to),
    enabled: enabled && signedIn,
    queryFn: async (): Promise<IntakeMarks> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('intake_day_marks')
        .select('local_date, mark')
        .eq('user_id', uid)
        .gte('local_date', from)
        .lte('local_date', to);
      if (error && isMissingBackend(error)) return {};
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.local_date, r.mark === 'skip' ? 'skip' : 'complete'] as const));
    },
  });
}

/** Marks days, or takes the mark off (`null`). */
export function useSetIntakeMark() {
  const qc = useQueryClient();
  const { uid, signedIn } = useUser();
  const marks = ['week', 'marks', uid];
  return useMutation({
    mutationFn: async ({ dates, mark }: { dates: readonly string[]; mark: coach.IntakeMark | null }) => {
      assertSupabase();
      if (!signedIn) throw new Error('not_signed_in');
      const { error } = mark
        ? await supabase.from('intake_day_marks').upsert(dates.map((date) => ({ user_id: uid, local_date: date, mark })))
        : await supabase.from('intake_day_marks').delete().eq('user_id', uid).in('local_date', dates);
      if (error) throw error;
    },
    onMutate: async ({ dates, mark }) => {
      await qc.cancelQueries({ queryKey: marks });
      const before = qc.getQueriesData<IntakeMarks>({ queryKey: marks });
      qc.setQueriesData<IntakeMarks>({ queryKey: marks }, (old) => {
        const next: Record<string, coach.IntakeMark> = { ...old };
        for (const date of dates) {
          if (mark) next[date] = mark;
          else delete next[date];
        }
        return next;
      });
      return { before };
    },
    onError: (_e, _v, ctx) => ctx?.before.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => qc.invalidateQueries({ queryKey: marks }),
  });
}
