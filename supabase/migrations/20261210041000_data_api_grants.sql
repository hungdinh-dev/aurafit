-- =============================================================================
-- Explicit Data API grants.
--
-- The earlier migrations were written against Supabase's classic defaults, where
-- every new table in `public` was automatically granted to anon / authenticated /
-- service_role, and each migration only REVOKEs what clients must not do.
-- Newer projects no longer grant table privileges by default (default ACL for
-- `postgres` in `public` is only Dxtm), so on a fresh project authenticated users
-- and the Edge Functions (service_role) could not read or write anything.
--
-- This migration:
--   1. grants DML on all existing tables/views to authenticated + service_role,
--      and SELECT only to anon (no RLS policy targets anon, so anon sees no rows);
--   2. re-applies, verbatim, every table-level REVOKE / column GRANT of the earlier
--      migrations so the end state is exactly what they intended;
--   3. sets default privileges so future tables behave the same way.
-- Idempotent: safe on projects that still have the classic defaults.
-- RLS stays enabled on every table; these grants only let RLS decide.
-- =============================================================================

-- 1. Base grants ---------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- 2. Re-apply the restrictions of earlier migrations ---------------------------
-- 20261113000200_profile_init.sql
revoke insert, update, delete on public.coach_settings from anon, authenticated;
grant update (strictness, voice, free_days_per_week, free_day_mode,
              quiet_start, quiet_end, work_start, work_end)
  on public.coach_settings to authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, locale, timezone, sex, birth_date, height_cm,
              activity_level, experience_level, body_fat_pct, "character",
              character_name, onboarding_completed_at)
  on public.profiles to authenticated;

-- 20261113000300_nutrition_init.sql
revoke insert, update, delete, truncate on public.ai_requests from anon, authenticated;
revoke update, delete, truncate on public.nutrition_targets from anon, authenticated;
revoke insert, update, delete, truncate on public.barcode_products from anon, authenticated;

-- 20261113000400_health_init.sql
revoke insert, update, delete, truncate on public.daily_summaries from anon, authenticated;
revoke all on public.weekly_summaries, public.monthly_summaries, public.yearly_summaries from anon;

-- 20261113000500_tasks_init.sql
revoke insert, update, delete, truncate on public.task_templates from anon, authenticated;

-- 20261113000600_coach_init.sql
revoke insert, update, delete, truncate on
  public.daily_scores, public.coach_state, public.shield_ledger, public.stat_snapshots,
  public.quests, public.boss_battles, public.badges, public.user_badges
from anon, authenticated;

-- 20261113000700_workout_library.sql
revoke insert, update, delete, truncate on
  public.muscle_groups, public.muscles, public.muscle_heads, public.equipment,
  public.exercises, public.exercise_muscle_heads, public.exercise_equipment, public.exercise_media
from anon, authenticated;
revoke all on public.exercise_muscles from anon;

-- 20261113000800_workout_user.sql
revoke insert, update, delete, truncate on
  public.program_templates, public.program_template_sessions, public.program_template_exercises
from anon, authenticated;
revoke insert, update, delete, truncate on public.personal_records, public.muscle_recovery
from anon, authenticated;

-- 20261113000900_friends_init.sql
revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;
revoke insert on public.friendships from anon, authenticated;
grant insert (requester_id, addressee_id, status) on public.friendships to authenticated;
revoke update on public.invites from anon, authenticated;
revoke insert, update, delete, truncate on public.duo_streaks from anon, authenticated;
revoke all on public.public_profiles, public.public_coach_state from anon, authenticated;
grant select on public.public_profiles, public.public_coach_state to authenticated;

-- 3. Future objects -------------------------------------------------------------
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges for role postgres in schema public
  grant select on tables to anon;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to authenticated, service_role;
