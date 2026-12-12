-- =============================================================================
-- Activity bonus setting (HLT-08 FR-7 · BR-6)
--
-- "Cộng calo ngày vận động nhiều": on a day with more activity than the user's usual day, the
-- day's kcal target gains 50 % of the extra (50–500 kcal, all as carbs; @aurafit/core
-- nutrition.activityBonus). On by default; off keeps the plan target every day.
--
-- Stored in the existing per-user settings table (coach_settings, one row per user created by
-- private.handle_new_user). RLS is unchanged (owner select / update policies); clients only
-- update granted columns, so the new column gets its own column-level UPDATE grant.
-- export_my_data() copies coach_settings rows with to_jsonb (every column), and account deletion
-- cascades from auth.users – neither lists columns, so neither needs a change.
-- Re-running is safe ("if not exists", grants are idempotent).
-- =============================================================================

alter table public.coach_settings
  add column if not exists activity_bonus_enabled boolean not null default true;

comment on column public.coach_settings.activity_bonus_enabled is
  'HLT-08 FR-7: add 50 % of a big activity day''s extra activity to that day''s kcal target (50–500 kcal). Default on.';

grant update (activity_bonus_enabled) on public.coach_settings to authenticated;
