// Reads all a run needs about one user in one go (service role, RLS bypassed): one range query per
// table for the whole window. No facts and no points here: build.ts turns the rows into days.
//
// Cost per user and night: about 30 small requests, plus every set of the exercises trained lately
// (records.ts). Measured on the bundle: 12 ms of CPU with a few weeks of training, 35 ms with a year,
// against the 2 s a function gets. So one run closes about 50 to 150 users; whoever is left stays due
// for the next hour. Beyond that, let a trigger mark the days that were edited and score only those
// again, instead of everyone's last 7 days every night.
import { HISTORY_DAYS } from '../../../packages/core/src/coach/closeDay.ts';
import type { Db } from '../_shared/supabase.ts';
import { addDays, startOfIsoWeek } from '../_shared/time.ts';
import { SUMMARY_DAYS, WEIGH_IN_DAYS } from './build.ts';
import type { WindowRows } from './types.ts';

/** PostgREST returns at most this many rows per request. */
const PAGE = 1000;

/** Every row of a query. It must have a stable order, or rows can be missed between two pages. */
export async function fetchAll<T>(
  page: (first: number, last: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await page(at, at + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

async function fetchOne<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function loadWindow(
  admin: Db, who: { userId: string; timezone: string }, from: string, to: string,
): Promise<WindowRows> {
  const { userId } = who;
  const program = fetchOne(
    admin.from('programs').select('id, schedule_mode, started_on, total_weeks, days_per_week, next_rotation_index')
      .eq('user_id', userId).eq('status', 'active').order('created_at', { ascending: false }).limit(1).maybeSingle());

  const [
    coach_settings, profiles, coach_state, nutrition_targets, meal_entries, samples, weighIns, daily_summaries, daily_scores,
    free_days, rest_periods, quests, boss_battles, user_badges, task_definitions, task_logs, programs, planned_sessions,
    training_day_overrides, recurring_activities, workout_sessions, personal_records, survey_responses,
  ] = await Promise.all([
    fetchOne(admin.from('coach_settings').select('strictness, free_days_per_week').eq('user_id', userId).maybeSingle()),
    fetchOne(admin.from('profiles').select('sex, birth_date, height_cm').eq('user_id', userId).maybeSingle()),
    fetchOne(admin.from('coach_state').select('*').eq('user_id', userId).maybeSingle()),
    fetchAll((a, b) =>
      admin.from('nutrition_targets').select('effective_from, created_at, kcal, protein_g, sugar_g, explanation')
        .eq('user_id', userId).lte('effective_from', to).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('meal_entries').select('id, local_date, meal_slot, meal_items(kcal, protein_g, carb_g, fat_g, sugar_g)')
        .eq('user_id', userId).gte('local_date', from).lte('local_date', to).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('health_samples').select('type, value, start_at, end_at, local_date, source, metadata, created_at')
        .eq('user_id', userId).neq('type', 'weight').gte('local_date', from).lte('local_date', to).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('health_samples').select('type, value, start_at, end_at, local_date, source, metadata, created_at')
        .eq('user_id', userId).eq('type', 'weight').gte('local_date', addDays(from, -WEIGH_IN_DAYS)).lte('local_date', to)
        .order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('daily_summaries').select('*').eq('user_id', userId)
        .gte('local_date', addDays(from, -SUMMARY_DAYS)).lte('local_date', to).order('local_date').range(a, b)),
    fetchAll((a, b) =>
      admin.from('daily_scores').select('*').eq('user_id', userId)
        .gte('local_date', addDays(from, -HISTORY_DAYS)).lte('local_date', to).order('local_date').range(a, b)),
    fetchAll((a, b) =>
      admin.from('free_days').select('local_date, kind').eq('user_id', userId)
        .gte('local_date', from).lte('local_date', to).order('local_date').range(a, b)),
    fetchAll((a, b) =>
      admin.from('rest_periods').select('start_date, end_date').eq('user_id', userId)
        .lte('start_date', to).gte('end_date', from).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('quests').select('local_date, code, stat, xp_reward, params, completed_at').eq('user_id', userId)
        .gte('local_date', from).lte('local_date', to).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('boss_battles').select('week_start, boss_code, hits_required, hits, won_at, reward').eq('user_id', userId)
        .gte('week_start', startOfIsoWeek(from)).lte('week_start', to).order('week_start').range(a, b)),
    fetchAll((a, b) => admin.from('user_badges').select('badge_code').eq('user_id', userId).order('badge_code').range(a, b)),
    fetchAll((a, b) =>
      admin.from('task_definitions').select('id, days_of_week, is_active, created_at').eq('user_id', userId).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('task_logs').select('task_id, local_date, is_completed').eq('user_id', userId)
        .gte('local_date', from).lte('local_date', to).order('id').range(a, b)),
    program,
    program.then((p) =>
      p === null ? [] : fetchAll((a, b) =>
        admin.from('planned_sessions').select('id, name, week_no, day_of_week, rotation_index, is_deload')
          .eq('program_id', p.id).order('id').range(a, b))),
    fetchAll((a, b) =>
      admin.from('training_day_overrides').select('id, local_date, kind, action, to_date, replacement_session_id')
        .eq('user_id', userId).order('id').range(a, b)),
    fetchAll((a, b) =>
      admin.from('recurring_activities').select('id, weekday, action, starts_on, ends_on').eq('user_id', userId).order('id').range(a, b)),
    // Forgotten sessions can be older than the window (sessions.ts).
    fetchAll((a, b) =>
      admin.from('workout_sessions').select('id, local_date, status, started_at, planned_session_id, set_logs(exercise_id, completed_at)')
        .eq('user_id', userId).or(`status.eq.in_progress,local_date.gte.${from}`).order('id').range(a, b)),
    // Rows without their set are out of date (records.ts). One day more: `achieved_at` is in UTC.
    fetchAll((a, b) =>
      admin.from('personal_records').select('exercise_id, kind, value, set_log_id, achieved_at, is_first')
        .eq('user_id', userId).or(`set_log_id.is.null,achieved_at.gte.${addDays(from, -1)}`).order('id').range(a, b)),
    // Only refines the water target of someone without a program: a read error must not stop the day.
    admin.from('survey_responses').select('answers').eq('user_id', userId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('close-day: survey not read', userId, error.message);
        return error ? null : data;
      }),
  ]);

  return {
    user_id: userId,
    timezone: who.timezone,
    from,
    to,
    coach_settings,
    profiles,
    coach_state,
    nutrition_targets,
    meal_entries,
    health_samples: [...samples, ...weighIns],
    daily_summaries,
    daily_scores,
    free_days,
    rest_periods,
    quests,
    boss_battles,
    user_badges,
    task_definitions,
    task_logs,
    programs,
    planned_sessions,
    training_day_overrides,
    recurring_activities,
    workout_sessions,
    personal_records,
    survey_responses,
  };
}
