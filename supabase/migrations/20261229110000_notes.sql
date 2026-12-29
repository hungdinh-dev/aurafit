-- =============================================================================
-- Notes with a date and a reminder, and two notification kinds
--
--   notes                    one row per note: a title, maybe a date, a time and a reminder. Not tied to
--                            training: the shared calendar shows notes beside it.
--   queue_note_reminders()   turns the reminders that are due into inbox rows. send-push calls it first
--                            in every run; private.push_work_due() starts that run.
--   notifications.kind       + 'note_reminder' (new topic 'notes') and 'weekly_meeting' (topic weekly,
--                            written by weekly-review: 20261229110100_weekly_rhythm.sql).
--
-- The app stores what the user typed. When to remind (`remind_at`) and whether it happened
-- (`reminded_at`) belong to the server: a trigger works the moment out in the user's time zone, so the
-- app has no right to write either. A note is private text: it goes into its owner's notification and
-- into no log. export_my_data() picks the table up by its user_id column; account deletion cascades
-- from auth.users. Re-running is safe.
--
-- Keep in sync with packages/core/src/notes (reminderAt, NOTE_REMINDERS, NOTE_TITLE_MAX),
-- packages/core/src/notifications (kinds.ts, channels.ts) and supabase/functions/_shared/notify.ts.
-- =============================================================================

create table if not exists public.notes (
  -- The app sends its own id: a retry adds nothing, and "undo" can put a deleted note back.
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title              text not null,
  due_date           date,
  due_time           time(0),
  remind_before_min  integer,
  remind_at          timestamptz,
  reminded_at        timestamptz,
  done_at            timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- The trigger below has already removed the spaces around it.
  constraint notes_title_check check (char_length(title) between 1 and 300),
  -- Whole minutes, on the clock of the user (like planned_sessions.start_time).
  constraint notes_due_time_check
    check (due_time is null or (due_date is not null and due_time < time '24:00' and extract(second from due_time) = 0)),
  constraint notes_remind_before_min_check
    check (remind_before_min is null or (due_date is not null and remind_before_min in (0, 10, 30, 60, 1440)))
);

comment on table public.notes is
  'One row per note. Private text of its owner: never shown to friends, never written to a log.';
comment on column public.notes.due_time is 'Local time in profiles.timezone. Null = the whole day.';
comment on column public.notes.remind_before_min is
  'Minutes before the note (08:00 for a note without a time) to remind: 0, 10, 30, 60 or 1440. Null = no reminder.';
comment on column public.notes.remind_at is
  'Set by private.notes_before_write() only. Null = nothing (left) to remind.';
comment on column public.notes.reminded_at is
  'When queue_note_reminders() handled remind_at. Null again when remind_at moves.';

-- Open notes by date (done_at is null), done notes by when they were done, and the cascade from auth.users.
create index if not exists notes_user_done_due_idx on public.notes (user_id, done_at, due_date);
-- What the every-minute job looks at: nearly always empty.
create index if not exists notes_due_reminders_idx on public.notes (remind_at)
  where done_at is null and reminded_at is null and remind_at is not null;

-- ---------------------------------------------------------------------------
-- When to remind
-- ---------------------------------------------------------------------------
-- The lead time before the note, on the user's clock. When that moment has passed but the note has not,
-- the reminder comes at the note's own time; when both have passed there is none.
create or replace function private.note_remind_at(p_date date, p_time time, p_before_min integer, p_timezone text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when m.early > now() then m.early when m.own > now() then m.own end
  from (
    select (d.due - make_interval(mins => p_before_min)) at time zone p_timezone as early,
           d.due at time zone p_timezone as own
    from (select p_date + coalesce(p_time, time '08:00') as due) as d
  ) as m
  where p_before_min is not null;
$$;

revoke all on function private.note_remind_at(date, time, integer, text) from public, anon, authenticated;

create or replace function private.notes_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.title := btrim(new.title, E' \t\r\n');

  -- A tick, another title and the mark of queue_note_reminders() leave the reminder alone. Reopening a
  -- note that was not reminded plans it again: its moment may have passed in between.
  if tg_op = 'UPDATE'
     and (new.due_date, new.due_time, new.remind_before_min, new.remind_at)
         is not distinct from (old.due_date, old.due_time, old.remind_before_min, old.remind_at)
     and not (old.done_at is not null and new.done_at is null and old.reminded_at is null) then
    return new;
  end if;

  new.remind_at := private.note_remind_at(new.due_date, new.due_time, new.remind_before_min, coalesce(
    (select p.timezone from public.profiles p where p.user_id = new.user_id), 'Asia/Ho_Chi_Minh'));
  if tg_op = 'INSERT' or new.remind_at is distinct from old.remind_at then
    new.reminded_at := null;
  end if;
  return new;
end;
$$;

revoke all on function private.notes_before_write() from public, anon, authenticated;

drop trigger if exists notes_before_write on public.notes;
create trigger notes_before_write
  before insert or update on public.notes
  for each row execute function private.notes_before_write();

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function private.set_updated_at();

-- "08:00" stays 08:00 on the user's clock when their time zone changes.
create or replace function private.profiles_move_note_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notes n
  set remind_at = private.note_remind_at(n.due_date, n.due_time, n.remind_before_min, new.timezone)
  where n.user_id = new.user_id and n.done_at is null and n.reminded_at is null and n.remind_before_min is not null;
  return null;
end;
$$;

revoke all on function private.profiles_move_note_reminders() from public, anon, authenticated;

drop trigger if exists profiles_move_note_reminders on public.profiles;
create trigger profiles_move_note_reminders
  after update of timezone on public.profiles
  for each row
  when (new.timezone is distinct from old.timezone)
  execute function private.profiles_move_note_reminders();

-- ---------------------------------------------------------------------------
-- Owner only; remind_at, reminded_at, user_id and updated_at are not the app's to write.
-- ---------------------------------------------------------------------------
alter table public.notes enable row level security;

drop policy if exists notes_owner_all on public.notes;
create policy notes_owner_all on public.notes
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Default privileges give new public tables everything to authenticated: take that back first.
revoke all on public.notes from anon, authenticated;
grant select, delete on public.notes to authenticated;
grant insert (id, title, due_date, due_time, remind_before_min, done_at, created_at) on public.notes to authenticated;
grant update (title, due_date, due_time, remind_before_min, done_at, created_at) on public.notes to authenticated;
grant select, insert, update, delete on public.notes to service_role;

-- ---------------------------------------------------------------------------
-- notifications: two kinds, one new topic
-- ---------------------------------------------------------------------------
create or replace function private.notification_topic(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'meal_reminder'    then 'meal'
    when 'intake_check'     then 'meal'
    when 'water_reminder'   then 'water'
    when 'weigh_reminder'   then 'weigh'
    when 'workout_reminder' then 'workout'
    when 'note_reminder'    then 'notes'
    when 'streak_milestone' then 'achievements'
    when 'streak_protected' then 'achievements'
    when 'level_up'         then 'achievements'
    when 'badge_earned'     then 'achievements'
    when 'aura_tier_up'     then 'achievements'
    when 'perfect_week'     then 'achievements'
    when 'boss_spawned'     then 'boss'
    when 'boss_defeated'    then 'boss'
    when 'target_adjusted'  then 'weekly'
    when 'tdee_proposed'    then 'weekly'
    when 'weekly_meeting'   then 'weekly'
    when 'friend_request'   then 'friends'
    when 'friend_accepted'  then 'friends'
  end;
$$;

revoke all on function private.notification_topic(text) from public;
grant execute on function private.notification_topic(text) to authenticated, service_role;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in (
    'meal_reminder', 'intake_check', 'water_reminder', 'weigh_reminder', 'workout_reminder', 'note_reminder',
    'streak_milestone', 'streak_protected', 'level_up', 'badge_earned', 'aura_tier_up',
    'perfect_week', 'boss_spawned', 'boss_defeated', 'target_adjusted', 'tdee_proposed', 'weekly_meeting',
    'friend_request', 'friend_accepted'));

alter table public.notification_preferences drop constraint if exists notification_preferences_muted_topics_check;
alter table public.notification_preferences add constraint notification_preferences_muted_topics_check
  check (muted_topics <@ array[
    'meal', 'water', 'weigh', 'workout', 'notes', 'achievements', 'boss', 'weekly', 'friends']::text[]);

alter table public.notification_preferences drop constraint if exists notification_preferences_push_muted_topics_check;
alter table public.notification_preferences add constraint notification_preferences_push_muted_topics_check
  check (push_muted_topics <@ array[
    'meal', 'water', 'weigh', 'workout', 'notes', 'achievements', 'boss', 'weekly', 'friends',
    'rest_timer', 'focus_timer']::text[]);

-- ---------------------------------------------------------------------------
-- Due reminders → inbox rows (service role: send-push). Returns how many notifications were created.
-- ---------------------------------------------------------------------------
create or replace function public.queue_note_reminders()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  -- Two runs at once: the second skips the rows the first one holds, and no longer finds them after it.
  with due as (
    select n.id
    from public.notes n
    where n.done_at is null and n.reminded_at is null and n.remind_at is not null and n.remind_at <= now()
    order by n.remind_at
    limit 500
    for update skip locked
  ), marked as (
    update public.notes n
    set reminded_at = now()
    from due
    where n.id = due.id
    returning n.id, n.user_id, n.title, n.due_date, n.due_time, n.remind_at
  ), queued as (
    insert into public.notifications (user_id, kind, params, link, dedupe_key)
    select m.user_id,
           'note_reminder',
           jsonb_build_object(
             'note_id', m.id,
             'title', left(m.title, 120),
             'time', to_char(m.due_time, 'HH24:MI'),
             'date', to_char(m.due_date, 'YYYY-MM-DD'),
             -- False = tomorrow. A note of late yesterday, reminded after midnight, is not "tomorrow".
             'today', m.due_date <= private.user_today(m.user_id)),
           '/notes',
           'note:' || m.id || ':' || extract(epoch from m.remind_at)::bigint
    from marked m
    -- More than 3 hours late (the job was down) is noise; the note itself still shows as overdue.
    where m.remind_at >= now() - interval '3 hours'
      and not private.notification_muted(m.user_id, 'note_reminder')
    on conflict (user_id, dedupe_key) do nothing
    returning 1
  )
  select count(*)::integer from queued;
$$;

comment on function public.queue_note_reminders() is
  'Marks the note reminders that are due and creates their notifications. Service role only (send-push, every minute).';

revoke all on function public.queue_note_reminders() from public, anon, authenticated;
grant execute on function public.queue_note_reminders() to service_role;

-- Is there anything for send-push in the next minute? (20261219000000_web_push.sql) + a due note.
create or replace function private.push_work_due()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.notifications n
           where n.push_state = 'pending' and n.created_at > now() - interval '12 hours')
      or exists (
           select 1 from public.scheduled_pushes s
           where s.fire_at < now() + interval '70 seconds')
      or exists (
           select 1 from public.notes t
           where t.done_at is null and t.reminded_at is null and t.remind_at is not null and t.remind_at <= now());
$$;

revoke all on function private.push_work_due() from public, anon, authenticated;
