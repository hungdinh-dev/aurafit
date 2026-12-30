-- =============================================================================
-- "Forgot to end the workout" (WRK-46, WRK-26, ADM-22, NTF-02, NTF-03)
--
--   app_config_*                     key 'training': the training rules an admin publishes (on/off,
--                                    minutes before the question, hours before the server ends a
--                                    session). Draft, publish and rollback as for survey and theme.
--   get_client_config()              + 'training'.
--   workout_sessions.idle_gap_min    the longest silence of a session before its times were corrected.
--   scheduled_pushes                 kind + 'workout_idle' ("your workout is still running"), params
--                                    for its text. Sent by send-push, never in quiet hours.
--   push_muted_topics                + 'finish_workout', the switch of 'workout_idle'.
--   workout_sessions trigger         a session that stops being in progress takes its waiting push
--                                    with it, whoever ended it.
--   admin_training_gaps()            how many of the latest sessions each threshold would have asked
--                                    about. Counts only.
--
-- Apply before deploying close-day and send-push of the same change: send-push reads
-- scheduled_pushes.params. Re-running is safe.
--
-- Keep in sync with packages/core/src/workout (trainingRules.ts, endQuestion.ts longestSetGapMin) and
-- packages/core/src/notifications (kinds.ts, channels.ts).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- App config: a third key
-- ---------------------------------------------------------------------------
alter table public.app_config_versions drop constraint if exists app_config_versions_key_check;
alter table public.app_config_versions add constraint app_config_versions_key_check
  check (key in ('survey', 'theme', 'training'));

alter table public.app_config_drafts drop constraint if exists app_config_drafts_key_check;
alter table public.app_config_drafts add constraint app_config_drafts_key_check
  check (key in ('survey', 'theme', 'training'));

comment on table public.app_config_versions is
  'Published survey / theme / training configs. Newest version per key is live (get_client_config).';

create or replace function public.get_client_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'survey',   (select jsonb_build_object('version', v.version, 'body', v.body)
                   from public.app_config_versions v where v.key = 'survey'
                   order by v.version desc limit 1),
    'theme',    (select jsonb_build_object('version', v.version, 'body', v.body)
                   from public.app_config_versions v where v.key = 'theme'
                   order by v.version desc limit 1),
    'training', (select jsonb_build_object('version', v.version, 'body', v.body)
                   from public.app_config_versions v where v.key = 'training'
                   order by v.version desc limit 1)
  );
$$;
revoke all on function public.get_client_config() from public;
grant execute on function public.get_client_config() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The silence before the correction
-- ---------------------------------------------------------------------------
alter table public.workout_sessions add column if not exists idle_gap_min smallint;
alter table public.workout_sessions drop constraint if exists workout_sessions_idle_gap_min_check;
alter table public.workout_sessions add constraint workout_sessions_idle_gap_min_check
  check (idle_gap_min between 0 and 1440);

comment on column public.workout_sessions.idle_gap_min is
  'Longest time without a set, in minutes, when the session was ended and before its times were corrected. A session ended as stale (server or app): the time from its last set to that moment. Null = not recorded (older clients, no set): statistics compute it from the sets.';

-- ---------------------------------------------------------------------------
-- The reminder: a third timer push
-- ---------------------------------------------------------------------------
alter table public.scheduled_pushes add column if not exists params jsonb not null default '{}';

alter table public.scheduled_pushes drop constraint if exists scheduled_pushes_params_check;
alter table public.scheduled_pushes add constraint scheduled_pushes_params_check
  check (jsonb_typeof(params) = 'object' and pg_column_size(params) < 500);

alter table public.scheduled_pushes drop constraint if exists scheduled_pushes_kind_check;
alter table public.scheduled_pushes add constraint scheduled_pushes_kind_check
  check (kind in ('rest_done', 'focus_done', 'workout_idle'));

comment on table public.scheduled_pushes is
  'WRK-22 / TSK-02 / WRK-46: one pending timer push per user and kind (end of a rest, end of a focus session, workout still running without a new set). The app upserts it and deletes it when it no longer applies; send-push deletes it when it fires, and drops a workout_idle that falls in quiet hours.';
comment on column public.scheduled_pushes.params is
  'What the text needs. workout_idle: {title?: name of the planned session, minutes?: minutes without a set}.';

-- ---------------------------------------------------------------------------
-- Its switch
-- ---------------------------------------------------------------------------
alter table public.notification_preferences drop constraint if exists notification_preferences_push_muted_topics_check;
alter table public.notification_preferences add constraint notification_preferences_push_muted_topics_check
  check (push_muted_topics <@ array[
    'meal', 'water', 'weigh', 'workout', 'notes', 'achievements', 'boss', 'weekly', 'friends',
    'rest_timer', 'focus_timer', 'finish_workout']::text[]);

comment on column public.notification_preferences.push_muted_topics is
  'NTF-02: topics kept in the inbox but not pushed, plus rest_timer / focus_timer / finish_workout (push-only timers that are off).';

create or replace function private.scheduled_pushes_skip_muted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.push_muted(new.user_id, case new.kind
       when 'rest_done' then 'rest_timer'
       when 'focus_done' then 'focus_timer'
       when 'workout_idle' then 'finish_workout'
     end) then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function private.scheduled_pushes_skip_muted() from public, anon, authenticated;

create or replace function private.notification_preferences_apply_mutes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
  set push_state = 'skipped'
  where n.user_id = new.user_id
    and n.push_state = 'pending'
    and private.notification_topic(n.kind) = any (new.push_muted_topics || new.muted_topics);

  delete from public.scheduled_pushes s
  where s.user_id = new.user_id
    and ((s.kind = 'rest_done' and 'rest_timer' = any (new.push_muted_topics))
      or (s.kind = 'focus_done' and 'focus_timer' = any (new.push_muted_topics))
      or (s.kind = 'workout_idle' and 'finish_workout' = any (new.push_muted_topics)));
  return null;
end;
$$;

revoke all on function private.notification_preferences_apply_mutes() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- An ended workout takes its waiting push with it (the app on any device, or close-day)
-- ---------------------------------------------------------------------------
create or replace function private.workout_sessions_drop_idle_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One session runs at a time, so the user's one 'workout_idle' row is this session's.
  delete from public.scheduled_pushes s where s.user_id = new.user_id and s.kind = 'workout_idle';
  return null;
end;
$$;

revoke all on function private.workout_sessions_drop_idle_push() from public, anon, authenticated;

drop trigger if exists workout_sessions_drop_idle_push on public.workout_sessions;
create trigger workout_sessions_drop_idle_push
  after update of status on public.workout_sessions
  for each row
  when (old.status = 'in_progress' and new.status is distinct from 'in_progress')
  execute function private.workout_sessions_drop_idle_push();

-- ---------------------------------------------------------------------------
-- Admin: what would a threshold have asked? (/admin/training)
-- ---------------------------------------------------------------------------
-- The 50 newest completed sessions of the last 90 days with a set, logged as they happened. Their gap
-- is the recorded one, else the longest time between two sets or from the last one to the end
-- (core longestSetGapMin). Numbers only: no ids, no names.
create or replace function public.admin_training_gaps()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin', 'content_editor']);
  v_out  jsonb;
begin
  with recent as (
    select w.id, w.ended_at, w.idle_gap_min
    from public.workout_sessions w
    where w.status = 'completed'
      and not w.logged_later
      and w.started_at >= now() - interval '90 days'
      and exists (select 1 from public.set_logs s where s.session_id = w.id)
    order by w.started_at desc
    limit 50
  ), gaps as (
    select coalesce(r.idle_gap_min::integer, (
      select floor(extract(epoch from max(p.at - p.previous)) / 60)::integer
      from (
        select t.at, lag(t.at) over (order by t.at) as previous
        from (
          select s.completed_at as at from public.set_logs s where s.session_id = r.id
          union all
          -- The end, never before the last set; greatest() skips a missing ended_at.
          select greatest(r.ended_at, max(s.completed_at)) from public.set_logs s where s.session_id = r.id
        ) t
      ) p
    )) as gap
    from recent r
  )
  select jsonb_build_object(
    'sessions', (select count(*) from gaps),
    'days', 90,
    'asked', (
      select jsonb_agg(jsonb_build_object(
               'minutes', m.minutes,
               'sessions', (select count(*) from gaps g where g.gap >= m.minutes))
             order by m.minutes)
      from generate_series(15, 120, 5) as m (minutes))
  ) into v_out;
  return v_out;
end;
$$;

comment on function public.admin_training_gaps() is
  'ADM-22: of the latest sessions, how many had a silence of at least 15, 20 … 120 minutes. Counts only.';

revoke all on function public.admin_training_gaps() from public, anon;
grant execute on function public.admin_training_gaps() to authenticated;
