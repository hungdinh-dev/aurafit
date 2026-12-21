-- =============================================================================
-- Session start time + reminder (WRK-35) and "do another session instead today" (WRK-36).
-- 21/12/2026. Additive only; safe to re-run (if not exists, drop-if-exists before re-adding).
--
--   planned_sessions.start_time         local wall-clock time the user plans to start the session
--                                       (whole minutes, no time zone: read in profiles.timezone).
--   planned_sessions.remind_before_min  minutes before start_time to push a reminder (5–240);
--                                       null = no reminder. The app writes both (owner RLS);
--                                       send-reminders reads them for today's session.
--   training_day_overrides              new action 'instead': train `replacement_session_id`
--                                       on local_date instead of the planned session. It has no
--                                       to_date (the target check is unchanged). The replacement
--                                       must be one of the user's own planned sessions.
--   notifications.kind                  new 'workout_reminder' (topic 'workout'). It is a
--                                       reminder kind: the app may insert it (RLS, like the
--                                       other reminders) and it counts toward
--                                       notification_preferences.max_reminders_per_day.
--
-- Keep in sync with packages/core/src/notifications/kinds.ts, supabase/functions/_shared/notify.ts
-- and packages/core/src/workout/calendar.ts (OverrideAction).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- planned_sessions: start time + reminder lead
-- ---------------------------------------------------------------------------
alter table public.planned_sessions
  add column if not exists start_time time,
  add column if not exists remind_before_min smallint;

alter table public.planned_sessions drop constraint if exists planned_sessions_start_time_check;
alter table public.planned_sessions add constraint planned_sessions_start_time_check
  check (start_time is null or extract(second from start_time) = 0);

alter table public.planned_sessions drop constraint if exists planned_sessions_remind_before_min_check;
alter table public.planned_sessions add constraint planned_sessions_remind_before_min_check
  check (remind_before_min is null or remind_before_min between 5 and 240);

comment on column public.planned_sessions.start_time is
  'WRK-35: planned local start time (whole minutes, user time zone). Null = no time set.';
comment on column public.planned_sessions.remind_before_min is
  'WRK-35: push a workout_reminder this many minutes before start_time (5–240). Null = no reminder.';

-- ---------------------------------------------------------------------------
-- training_day_overrides: action 'instead' + replacement session
-- ---------------------------------------------------------------------------
alter table public.training_day_overrides
  add column if not exists replacement_session_id uuid
    references public.planned_sessions (id) on delete cascade;

comment on column public.training_day_overrides.replacement_session_id is
  'WRK-36: with action ''instead'', the planned session trained on local_date in place of the planned one.';

create index if not exists training_day_overrides_replacement_idx
  on public.training_day_overrides (replacement_session_id);

alter table public.training_day_overrides drop constraint if exists training_day_overrides_action_check;
alter table public.training_day_overrides add constraint training_day_overrides_action_check
  check (action in ('replace', 'shift', 'lighter', 'keep', 'move', 'swap', 'instead'));

alter table public.training_day_overrides drop constraint if exists training_day_overrides_replacement_check;
alter table public.training_day_overrides add constraint training_day_overrides_replacement_check
  check ((action = 'instead') = (replacement_session_id is not null));

-- training_day_overrides_target_check ((action in ('move','swap')) = (to_date is not null)) is
-- unchanged: an 'instead' row has no to_date.

-- Owner-only as before, and the replacement must be one of the owner's own planned sessions.
drop policy if exists training_day_overrides_owner_all on public.training_day_overrides;
create policy training_day_overrides_owner_all on public.training_day_overrides
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      training_day_overrides.replacement_session_id is null
      or exists (
        select 1 from public.planned_sessions ps
        where ps.id = training_day_overrides.replacement_session_id and ps.user_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- notifications: kind 'workout_reminder', topic 'workout'
-- ---------------------------------------------------------------------------
create or replace function private.notification_topic(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'meal_reminder'    then 'meal'
    when 'water_reminder'   then 'water'
    when 'weigh_reminder'   then 'weigh'
    when 'workout_reminder' then 'workout'
    when 'streak_milestone' then 'achievements'
    when 'streak_protected' then 'achievements'
    when 'level_up'         then 'achievements'
    when 'badge_earned'     then 'achievements'
    when 'aura_tier_up'     then 'achievements'
    when 'perfect_week'     then 'achievements'
    when 'boss_spawned'     then 'boss'
    when 'boss_defeated'    then 'boss'
    when 'target_adjusted'  then 'weekly'
    when 'friend_request'   then 'friends'
    when 'friend_accepted'  then 'friends'
  end;
$$;

revoke all on function private.notification_topic(text) from public;
grant execute on function private.notification_topic(text) to authenticated, service_role;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in (
    'meal_reminder', 'water_reminder', 'weigh_reminder', 'workout_reminder',
    'streak_milestone', 'streak_protected', 'level_up', 'badge_earned', 'aura_tier_up',
    'perfect_week', 'boss_spawned', 'boss_defeated', 'target_adjusted',
    'friend_request', 'friend_accepted'));

-- The app may only create its own reminders (NTF-04 light); everything else comes from the server.
drop policy if exists notifications_owner_insert_reminders on public.notifications;
create policy notifications_owner_insert_reminders on public.notifications
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and kind in ('meal_reminder', 'water_reminder', 'weigh_reminder', 'workout_reminder')
    and dedupe_key is not null
  );

-- The new topic can be switched off (muted_topics) or kept in the inbox only (push_muted_topics).
alter table public.notification_preferences drop constraint if exists notification_preferences_muted_topics_check;
alter table public.notification_preferences add constraint notification_preferences_muted_topics_check
  check (muted_topics <@ array[
    'meal', 'water', 'weigh', 'workout', 'achievements', 'boss', 'weekly', 'friends']::text[]);

alter table public.notification_preferences drop constraint if exists notification_preferences_push_muted_topics_check;
alter table public.notification_preferences add constraint notification_preferences_push_muted_topics_check
  check (push_muted_topics <@ array[
    'meal', 'water', 'weigh', 'workout', 'achievements', 'boss', 'weekly', 'friends',
    'rest_timer', 'focus_timer']::text[]);
