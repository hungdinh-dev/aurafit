-- =============================================================================
-- In-app notifications (NTF-01, NTF-02, NTF-03 permission memo, NTF-04 light) and
-- rest mode / hide numbers (COA-09, COA-10). 16/12/2026.
--
-- PO decision: in-app first. No push delivery yet (no push_subscriptions, no VAPID keys).
--
--   notifications            one row per in-app notification. Title / body are NOT stored: the
--                            app renders them from `kind` + `params` (i18n), so the language,
--                            "hide numbers" and wording follow the reader. Rows come from:
--                              • close-day Edge Function (achievements, boss),
--                              • weekly-review Edge Function (target adjusted),
--                              • the friendships trigger below (friend request / accepted),
--                              • the app itself, for the three reminder kinds only (RLS).
--                            `dedupe_key` (unique per user) makes every insert idempotent.
--                            Rows older than 30 days are deleted by close-day.
--   notification_preferences one row per user (optional, defaults when missing): muted topics,
--                            max reminders per day, and the last browser / OS permission answer
--                            so the later push round knows who already said yes or no.
--                            Quiet hours stay in coach_settings.quiet_start / quiet_end.
--   rest_periods             COA-09: start / end date (inclusive, ≤ 14 days) + optional reason.
--                            close-day passes `restMode` to core, which holds streak, Aura,
--                            quests, boss and XP for those days. No backdating (trigger).
--   coach_settings           COA-10: hide_numbers (kcal, macros, weight), hide_scores (streak,
--                            points, Aura). Display-only flags, read by the app.
--
-- RLS: owner-only on every new table. export_my_data() picks the new tables up by their
-- user_id column; account deletion cascades from auth.users.
-- Re-running is safe ("if not exists", "or replace", drop-if-exists for policies / triggers).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Topics: the switches of the notification settings screen. Kinds map to one topic.
-- Keep in sync with apps/mobile/src/features/notifications/kinds.ts and
-- supabase/functions/_shared/notify.ts.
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

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in (
                'meal_reminder', 'water_reminder', 'weigh_reminder',
                'streak_milestone', 'streak_protected', 'level_up', 'badge_earned', 'aura_tier_up',
                'perfect_week', 'boss_spawned', 'boss_defeated', 'target_adjusted',
                'friend_request', 'friend_accepted')),
  -- Values for the i18n strings (numbers, codes, a friend's display name). Small by design.
  params      jsonb not null default '{}'::jsonb
                check (jsonb_typeof(params) = 'object' and octet_length(params::text) <= 2000),
  -- In-app route opened by the notification's action, e.g. '/friends'.
  link        text check (link is null or (link ~ '^/[A-Za-z0-9/_?=&.%-]*$' and char_length(link) <= 200)),
  dedupe_key  text check (dedupe_key is null or char_length(dedupe_key) between 1 and 120),
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  constraint notifications_user_dedupe_key unique (user_id, dedupe_key)
);

comment on table public.notifications is
  'NTF-01 in-app notifications. Text is rendered by the app from kind + params. Deleted after 30 days (close-day).';

create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists notifications_owner_select on public.notifications;
create policy notifications_owner_select on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists notifications_owner_update on public.notifications;
create policy notifications_owner_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists notifications_owner_delete on public.notifications;
create policy notifications_owner_delete on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- The app may only create its own reminders (NTF-04 light); everything else comes from the server.
drop policy if exists notifications_owner_insert_reminders on public.notifications;
create policy notifications_owner_insert_reminders on public.notifications
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and kind in ('meal_reminder', 'water_reminder', 'weigh_reminder')
    and dedupe_key is not null
  );

revoke all on public.notifications from anon;
revoke insert, update on public.notifications from authenticated;
grant select, delete on public.notifications to authenticated;
grant insert (user_id, kind, params, link, dedupe_key) on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- ---------------------------------------------------------------------------
-- notification_preferences – 1 row per user, created by the app on first change
-- ---------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id                uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  muted_topics           text[] not null default '{}'
                           check (muted_topics <@ array['meal', 'water', 'weigh', 'achievements', 'boss', 'weekly', 'friends']::text[]),
  -- Reminder kinds only (meal / water / weigh); achievements and friends do not count.
  max_reminders_per_day  smallint not null default 3 check (max_reminders_per_day between 1 and 6),
  -- Last answer of the browser / OS permission prompt (NTF-03). Push itself comes later.
  push_permission        text check (push_permission in ('default', 'granted', 'denied', 'unsupported')),
  push_permission_at     timestamptz,
  updated_at             timestamptz not null default now()
);

comment on table public.notification_preferences is
  'NTF-02 per-user notification settings. Missing row = defaults. Quiet hours live in coach_settings.';

drop trigger if exists notification_preferences_set_updated_at on public.notification_preferences;
create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

alter table public.notification_preferences enable row level security;

drop policy if exists notification_preferences_owner_all on public.notification_preferences;
create policy notification_preferences_owner_all on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.notification_preferences from anon;
grant select, insert, update, delete on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;

-- Topic muted for a user? Used by the friendships trigger (Edge Functions read the row directly).
create or replace function private.notification_muted(p_user_id uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.notification_topic(p_kind) = any (np.muted_topics)
    from public.notification_preferences np
    where np.user_id = p_user_id), false);
$$;

revoke all on function private.notification_muted(uuid, text) from public, anon, authenticated;
grant execute on function private.notification_muted(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Friend request / accepted → notification for the other person
-- ---------------------------------------------------------------------------
create or replace function private.friendships_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to    uuid;
  v_from  uuid;
  v_kind  text;
  v_name  text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    v_to := new.addressee_id; v_from := new.requester_id; v_kind := 'friend_request';
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    v_to := new.requester_id; v_from := new.addressee_id; v_kind := 'friend_accepted';
  else
    return new;
  end if;

  if private.notification_muted(v_to, v_kind) then
    return new;
  end if;

  select coalesce(p.display_name, p.username::text) into v_name
  from public.profiles p where p.user_id = v_from;

  insert into public.notifications (user_id, kind, params, link, dedupe_key)
  values (
    v_to,
    v_kind,
    jsonb_build_object('name', left(coalesce(v_name, ''), 60), 'user_id', v_from),
    '/friends',
    v_kind || ':' || new.id::text)
  on conflict (user_id, dedupe_key) do nothing;
  return new;
end;
$$;

revoke all on function private.friendships_notify() from public, anon, authenticated;

drop trigger if exists friendships_notify on public.friendships;
create trigger friendships_notify
  after insert or update of status on public.friendships
  for each row execute function private.friendships_notify();

-- ---------------------------------------------------------------------------
-- rest_periods (COA-09)
-- ---------------------------------------------------------------------------
create table if not exists public.rest_periods (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_date  date not null,
  end_date    date not null,
  reason      text check (reason in ('sick', 'travel', 'busy', 'period', 'other')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint rest_periods_dates_check check (end_date >= start_date),
  -- At most 14 days per period (RestMode.dc.html: 1–14).
  constraint rest_periods_length_check check (end_date - start_date <= 13)
);

comment on table public.rest_periods is
  'COA-09 rest mode: days in [start_date, end_date] are held by close-day (streak, Aura, quests, boss, XP).';
comment on column public.rest_periods.reason is 'Optional, private to the user: sick, travel, busy, period, other.';

create index if not exists rest_periods_user_dates_idx on public.rest_periods (user_id, start_date desc, end_date);

drop trigger if exists rest_periods_set_updated_at on public.rest_periods;
create trigger rest_periods_set_updated_at
  before update on public.rest_periods
  for each row execute function private.set_updated_at();

-- No backdating: a rest period cannot reach into days the user has already lived through,
-- otherwise it could be used to rescue a broken streak after the fact. The one allowed step back
-- is "end early" → end_date = yesterday. The service role (support, tests) is not limited.
create or replace function private.rest_periods_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date := private.user_today(new.user_id);
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.start_date < v_today or new.start_date > v_today + 30 then
      raise exception 'rest period must start between today and 30 days ahead' using errcode = 'P0001';
    end if;
  else
    if new.user_id <> old.user_id or new.start_date <> old.start_date then
      raise exception 'rest period start cannot change' using errcode = 'P0001';
    end if;
    if new.end_date <> old.end_date then
      -- Only a running (or just ended) period can change, and never before yesterday.
      if old.end_date < v_today - 1 or new.end_date < v_today - 1 then
        raise exception 'rest period is over' using errcode = 'P0001';
      end if;
    end if;
  end if;

  if exists (
    select 1 from public.rest_periods r
    where r.user_id = new.user_id
      and r.id <> new.id
      and r.start_date <= new.end_date
      and r.end_date >= new.start_date
  ) then
    raise exception 'rest periods cannot overlap' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists rest_periods_guard on public.rest_periods;
create trigger rest_periods_guard
  before insert or update on public.rest_periods
  for each row execute function private.rest_periods_guard();

alter table public.rest_periods enable row level security;

drop policy if exists rest_periods_owner_select on public.rest_periods;
create policy rest_periods_owner_select on public.rest_periods
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists rest_periods_owner_insert on public.rest_periods;
create policy rest_periods_owner_insert on public.rest_periods
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists rest_periods_owner_update on public.rest_periods;
create policy rest_periods_owner_update on public.rest_periods
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Deleting is "cancel before it really started": only periods starting today or later.
drop policy if exists rest_periods_owner_delete on public.rest_periods;
create policy rest_periods_owner_delete on public.rest_periods
  for delete to authenticated
  using (user_id = (select auth.uid()) and start_date >= private.user_today(user_id));

revoke all on public.rest_periods from anon;
revoke update on public.rest_periods from authenticated;
grant select, insert, delete on public.rest_periods to authenticated;
grant update (end_date, reason) on public.rest_periods to authenticated;
grant all on public.rest_periods to service_role;

-- ---------------------------------------------------------------------------
-- coach_settings: hide numbers (COA-10)
-- ---------------------------------------------------------------------------
alter table public.coach_settings
  add column if not exists hide_numbers boolean not null default false,
  add column if not exists hide_scores  boolean not null default false;

comment on column public.coach_settings.hide_numbers is
  'COA-10: hide kcal, macro grams and weight in the app (quality labels instead). Display only.';
comment on column public.coach_settings.hide_scores is
  'COA-10: hide streak count, day points and Aura score in the app. Display only.';

grant update (hide_numbers, hide_scores) on public.coach_settings to authenticated;
