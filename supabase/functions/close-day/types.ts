// close-day data shapes: the raw rows of one user's window (load.ts reads them), one day built from
// them (build.ts), and the payloads of the two RPCs (coach-adapter.ts).
import type { Tables } from '@aurafit/db';
import type { DayFacts } from '../../../packages/core/src/coach/dayFacts.ts';
import type { FreeDayRequest } from '../../../packages/core/src/coach/freeDay.ts';
import type { Quest, QuestFacts } from '../../../packages/core/src/coach/quests.ts';
import type { DayResult, Strictness } from '../../../packages/core/src/coach/types.ts';

type Cols<R, K extends keyof R> = Pick<R, K>;

/**
 * Everything one run needs about a user, as the tables return it: key = table name. Plain JSON, so
 * exported rows can be fed to build.ts as well. Rows outside the needed range are ignored.
 */
export interface WindowRows {
  user_id: string;
  timezone: string;
  /** Days that are scored: `from` … `to`. `to` = the day to close, or the last closed day. */
  from: string;
  to: string;
  coach_settings: Cols<Tables<'coach_settings'>, 'strictness' | 'free_days_per_week'> | null;
  profiles: Cols<Tables<'profiles'>, 'sex' | 'birth_date' | 'height_cm'> | null;
  coach_state: CoachStateRow | null;
  /** All targets up to `to`. */
  nutrition_targets: Cols<
    Tables<'nutrition_targets'>, 'effective_from' | 'created_at' | 'kcal' | 'protein_g' | 'sugar_g' | 'explanation'
  >[];
  meal_entries: (Cols<Tables<'meal_entries'>, 'id' | 'local_date' | 'meal_slot'> & {
    meal_items: Cols<Tables<'meal_items'>, 'kcal' | 'protein_g' | 'carb_g' | 'fat_g' | 'sugar_g'>[];
  })[];
  /** The window, plus the weigh-ins of the `WEIGH_IN_DAYS` before it. */
  health_samples: Cols<
    Tables<'health_samples'>, 'type' | 'value' | 'start_at' | 'end_at' | 'local_date' | 'source' | 'metadata' | 'created_at'
  >[];
  /** From `SUMMARY_DAYS` before the window (usual wake-up time). */
  daily_summaries: SummaryRow[];
  /** From `HISTORY_DAYS` before the window. A row = the day is closed. */
  daily_scores: ScoreRow[];
  free_days: Cols<Tables<'free_days'>, 'local_date' | 'kind'>[];
  rest_periods: Cols<Tables<'rest_periods'>, 'start_date' | 'end_date'>[];
  quests: Cols<Tables<'quests'>, 'local_date' | 'code' | 'stat' | 'xp_reward' | 'params' | 'completed_at'>[];
  /** From the first week of the window. */
  boss_battles: Cols<Tables<'boss_battles'>, 'week_start' | 'boss_code' | 'hits_required' | 'hits' | 'won_at' | 'reward'>[];
  user_badges: Cols<Tables<'user_badges'>, 'badge_code'>[];
  /** Also the deactivated ones: their old check marks still count. */
  task_definitions: Cols<Tables<'task_definitions'>, 'id' | 'days_of_week' | 'is_active' | 'created_at'>[];
  task_logs: Cols<Tables<'task_logs'>, 'task_id' | 'local_date' | 'is_completed'>[];
  /** The active program. */
  programs: Cols<
    Tables<'programs'>, 'id' | 'schedule_mode' | 'started_on' | 'total_weeks' | 'days_per_week' | 'next_rotation_index'
  > | null;
  planned_sessions: Cols<
    Tables<'planned_sessions'>, 'id' | 'name' | 'week_no' | 'day_of_week' | 'rotation_index' | 'is_deload'
  >[];
  training_day_overrides: Cols<
    Tables<'training_day_overrides'>, 'id' | 'local_date' | 'kind' | 'action' | 'to_date' | 'replacement_session_id'
  >[];
  recurring_activities: Cols<Tables<'recurring_activities'>, 'id' | 'weekday' | 'action' | 'starts_on' | 'ends_on'>[];
  /** Any status; sessions still in progress whatever their date. */
  workout_sessions: (Cols<Tables<'workout_sessions'>, 'id' | 'local_date' | 'status' | 'started_at' | 'planned_session_id'> & {
    set_logs: Cols<Tables<'set_logs'>, 'exercise_id' | 'completed_at'>[];
  })[];
  /** The window, plus rows that lost their set. */
  personal_records: RecordRow[];
  /** The newest answers. */
  survey_responses: Cols<Tables<'survey_responses'>, 'answers'> | null;
}

export type RecordRow = Cols<
  Tables<'personal_records'>, 'exercise_id' | 'kind' | 'value' | 'set_log_id' | 'achieved_at' | 'is_first'
>;

export type SetRow = Cols<
  Tables<'set_logs'>,
  'id' | 'session_id' | 'exercise_id' | 'load_kg' | 'added_load_kg' | 'reps' | 'duration_sec' | 'is_warmup' | 'completed_at'
>;

/** What `daily_summaries` holds of a day. */
export interface DaySummary {
  kcal_in: number; protein_g: number; carb_g: number; fat_g: number; sugar_g: number;
  kcal_target: number | null; water_ml: number; sleep_min: number | null; sleep_quality: number | null;
  wake_time: string | null; steps: number | null; active_kcal: number | null; resting_hr: number | null;
  weight_kg: number | null; weight_trend_kg: number | null; is_free_day: boolean;
}
export type SummaryRow = DaySummary & { local_date: string };

export type ScoreRow = Cols<
  Tables<'daily_scores'>,
  | 'local_date' | 'nutrition_pts' | 'sleep_pts' | 'training_pts' | 'water_pts' | 'tasks_pts' | 'weight_pts'
  | 'total' | 'result' | 'strictness' | 'is_free_day' | 'shield_used' | 'breakdown'
>;

export type CoachStateRow = Cols<
  Tables<'coach_state'>,
  | 'xp' | 'level' | 'streak' | 'best_streak' | 'shields' | 'shield_fragments' | 'aura_score' | 'aura_tier' | 'mood'
  | 'last_closed_date' | 'last_streak_lost_date' | 'last_monthly_gift' | 'boss_wins'
>;

/** Facts of one user-day (build.ts). No points here: core turns `facts` into a score. */
export interface LoadedDay {
  localDate: string;
  facts: DayFacts;
  /** The program has no fixed days, so every trained day is a scheduled one. */
  rotation: boolean;
  scheduledThisWeek: number;
  activeTasks: number;
  freeDayRequest: FreeDayRequest;
  /** COA-09: the day lies inside one of the user's `rest_periods`. */
  restMode: boolean;
  /** Quests of the day (made by the previous close). */
  quests: { quest: Quest; completed: boolean }[];
  questFacts: QuestFacts;
  newPrs: number;
  calisthenicsLevelUps: number;
  tomorrow: { workoutScheduled: boolean; tasksScheduled: boolean; weighInDue: boolean };
  /** `is_free_day` follows from the score. */
  summary: Omit<DaySummary, 'is_free_day'>;
}

interface ScorePayload {
  nutrition_pts: number; sleep_pts: number; training_pts: number; water_pts: number; tasks_pts: number;
  weight_pts: number; penalty_pts: number; total: number; result: DayResult; shield_used: boolean;
  breakdown: Record<string, unknown>;
}
type StatPayload = { stat: string; value: number }[];
type LedgerPayload = { delta_shields: number; delta_fragments: number; reason: string; local_date: string }[];
interface BossPayload { week_start: string; hits: number; won_on: string | null; reward: Record<string, unknown> }
interface StatePayload {
  xp: number; level: number; streak: number; best_streak: number; shields: number; shield_fragments: number;
  aura_score: number; aura_tier: string; mood: string; last_streak_lost_date: string | null; boss_wins: number;
}

/** Payload of public.apply_close_day(p jsonb). */
export interface CloseDayPayload {
  user_id: string;
  local_date: string;
  summary: DaySummary;
  score: ScorePayload & { strictness: Strictness; is_free_day: boolean };
  state: StatePayload & { last_monthly_gift: string | null };
  ledger: LedgerPayload;
  badges: string[];
  stats: StatPayload;
  quests_completed: string[];
  quests_next: { local_date: string; code: string; stat: string; params: Record<string, number>; xp_reward: number }[];
  boss: (BossPayload & { boss_code: string; hits_required: number }) | null;
}

/** Payload of public.apply_recompute_days(p jsonb): days that are already closed, scored again. */
export interface RecomputePayload {
  user_id: string;
  /** coach_state the numbers were computed from; when it changed since, the RPC writes nothing. */
  base: { last_closed_date: string | null; xp: number; streak: number; shields: number; shield_fragments: number };
  state: StatePayload;
  days: {
    local_date: string;
    /** `null` = unchanged, for the summary and for the score. */
    summary: DaySummary | null;
    score: ScorePayload | null;
    /** Present = the full set of the day. */
    stats?: StatPayload;
    quests_completed: string[];
  }[];
  bosses: BossPayload[];
  ledger: LedgerPayload;
  badges: string[];
}
