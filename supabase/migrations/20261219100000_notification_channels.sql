-- NTF-02: a channel per notification type. Each topic is now one of
--   push   – stored in the inbox and pushed to the user's devices (the default),
--   inbox  – stored in the inbox only (topic in push_muted_topics),
--   off    – not created at all (topic in muted_topics, as before).
-- The two timer pushes (WRK-22 rest, TSK-02 focus) are push-only, so they are simply on or off:
-- 'rest_timer' / 'focus_timer' in push_muted_topics.
--
-- Everything is decided in the database, so the Edge Functions need no change:
--   notifications      the BEFORE INSERT trigger of 20261219000000 queues a row for push only when
--                      the topic is not push-muted;
--   scheduled_pushes   a BEFORE INSERT / UPDATE trigger drops a timer that is switched off;
--   preferences        when the lists change, rows already waiting (quiet hours) and timers already
--                      scheduled for a type that was just switched off are taken back.

alter table public.notification_preferences
  add column if not exists push_muted_topics text[] not null default '{}'
    check (push_muted_topics <@ array[
      'meal', 'water', 'weigh', 'achievements', 'boss', 'weekly', 'friends',
      'rest_timer', 'focus_timer']::text[]);

comment on column public.notification_preferences.push_muted_topics is
  'NTF-02: topics kept in the inbox but not pushed, plus rest_timer / focus_timer (push-only timers that are off).';

-- Is push switched off for this user and topic ('meal' … 'friends', 'rest_timer', 'focus_timer')?
create or replace function private.push_muted(p_user_id uuid, p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p_topic = any (np.push_muted_topics)
    from public.notification_preferences np
    where np.user_id = p_user_id), false);
$$;

revoke all on function private.push_muted(uuid, text) from public, anon, authenticated;
grant execute on function private.push_muted(uuid, text) to service_role;

-- Replaces the function of 20261219000000: a device is not enough, the topic must be pushable too.
create or replace function private.notifications_set_push_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.push_state := case
    when private.push_muted(new.user_id, private.notification_topic(new.kind)) then 'skipped'
    when exists (select 1 from public.push_subscriptions s where s.user_id = new.user_id) then 'pending'
    else 'skipped'
  end;
  new.pushed_at := null;
  return new;
end;
$$;

revoke all on function private.notifications_set_push_state() from public, anon, authenticated;

-- A timer that is switched off is not scheduled: the row is dropped without an error, so the app's
-- upsert stays a plain best-effort call.
create or replace function private.scheduled_pushes_skip_muted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.push_muted(new.user_id, case new.kind when 'rest_done' then 'rest_timer' when 'focus_done' then 'focus_timer' end) then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function private.scheduled_pushes_skip_muted() from public, anon, authenticated;

drop trigger if exists scheduled_pushes_skip_muted on public.scheduled_pushes;
create trigger scheduled_pushes_skip_muted
  before insert or update on public.scheduled_pushes
  for each row execute function private.scheduled_pushes_skip_muted();

-- Switching a type off also takes back what is already waiting: inbox rows held for the end of the
-- quiet hours, and a timer that is already scheduled.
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
      or (s.kind = 'focus_done' and 'focus_timer' = any (new.push_muted_topics)));
  return null;
end;
$$;

revoke all on function private.notification_preferences_apply_mutes() from public, anon, authenticated;

drop trigger if exists notification_preferences_apply_mutes_insert on public.notification_preferences;
create trigger notification_preferences_apply_mutes_insert
  after insert on public.notification_preferences
  for each row
  when (new.push_muted_topics <> '{}' or new.muted_topics <> '{}')
  execute function private.notification_preferences_apply_mutes();

drop trigger if exists notification_preferences_apply_mutes_update on public.notification_preferences;
create trigger notification_preferences_apply_mutes_update
  after update of push_muted_topics, muted_topics on public.notification_preferences
  for each row
  when (new.push_muted_topics is distinct from old.push_muted_topics or new.muted_topics is distinct from old.muted_topics)
  execute function private.notification_preferences_apply_mutes();
