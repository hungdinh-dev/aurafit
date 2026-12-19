-- =============================================================================
-- Web Push (NTF-03, NTF-04 server reminders, WRK-22 timers). 19/12/2026.
--
-- The installed web app (iPhone: Home Screen app, iOS 16.4+; Android; desktop) subscribes to the
-- browser's push service and registers the subscription here. Edge Functions send:
--   send-push       every minute (pg_cron): inbox notifications waiting in `notifications`
--                   (push_state = 'pending') and timers in `scheduled_pushes`.
--   send-reminders  every 15 minutes: creates the lunch / water / weigh-in reminders for people
--                   with a subscription while the app is closed (same rules as the app).
--
--   push_subscriptions   one row per device (browser push endpoint + keys + the app's origin).
--                        No direct client access: the keys are capabilities. The app goes through
--                        register_push_subscription / unregister_push_subscription.
--   notifications        + push_state ('pending' → 'sent' | 'skipped'), pushed_at. A trigger
--                        decides on insert: 'pending' only when the user has a subscription.
--                        Quiet hours are applied by send-push (the row waits, then is sent in one
--                        digest); rows older than 12 h (reminders: 3 h) are skipped, not sent late.
--   scheduled_pushes     a push at a moment the app chose: the end of a rest or focus timer while
--                        the phone is locked (the web has no local scheduled notifications).
--                        One row per user and kind; the app replaces or deletes it.
--
-- VAPID keys are NOT in the database: public key in the web build (EXPO_PUBLIC_VAPID_PUBLIC_KEY),
-- private key + subject in Edge Function secrets. See supabase/README.md §5b.
-- Re-running is safe ("if not exists", "or replace", drop-if-exists for policies / triggers).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Push services the server is willing to call. A subscription comes from the client, so the
-- endpoint must never be an arbitrary URL (SSRF). Keep in sync with
-- packages/core/src/webpush/index.ts (isPushEndpoint).
-- ---------------------------------------------------------------------------
create or replace function private.is_push_endpoint(p_endpoint text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_endpoint is not null
     and char_length(p_endpoint) <= 2000
     and p_endpoint ~ '^https://(web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)(:443)?/[^[:space:]]*$';
$$;

revoke all on function private.is_push_endpoint(text) from public;
grant execute on function private.is_push_endpoint(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- push_subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  endpoint       text not null,
  -- Browser keys in base64url without padding: P-256 point (65 bytes) and auth secret (16 bytes).
  p256dh         text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth           text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  -- Origin of the installed app: a tap on the notification opens origin || link. Stored per
  -- device so previews and a later domain change keep working.
  origin         text not null check (origin ~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?$' and char_length(origin) <= 200),
  platform       text not null default 'other' check (platform in ('ios', 'android', 'desktop', 'other')),
  user_agent     text check (user_agent is null or char_length(user_agent) <= 300),
  created_at     timestamptz not null default now(),
  -- Touched every time the app starts with push on (the subscription is re-registered).
  last_seen_at   timestamptz not null default now(),
  last_sent_at   timestamptz,
  -- Consecutive rejected sends (bad keys / token). 404 and 410 delete the row at once.
  failure_count  smallint not null default 0,
  constraint push_subscriptions_endpoint_key unique (endpoint),
  constraint push_subscriptions_endpoint_check check (private.is_push_endpoint(endpoint))
);

comment on table public.push_subscriptions is
  'NTF-03 Web Push subscriptions, one per device. Server-only (RLS without policies); the app uses register_push_subscription / unregister_push_subscription.';

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from anon, authenticated;
grant all on public.push_subscriptions to service_role;

-- Registers (or refreshes) this device for the signed-in user. A device belongs to whoever is
-- signed in on it now: the same endpoint under another account is removed, so the previous
-- person's notifications stop arriving here. At most 10 devices per user (oldest out).
create or replace function public.register_push_subscription(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_origin     text,
  p_platform   text default 'other',
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if not private.is_push_endpoint(p_endpoint) then
    raise exception 'unknown_push_service' using errcode = '22023';
  end if;

  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> v_uid;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, origin, platform, user_agent)
  values (
    v_uid, p_endpoint, p_p256dh, p_auth, p_origin,
    case when p_platform in ('ios', 'android', 'desktop') then p_platform else 'other' end,
    left(p_user_agent, 300))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh,
        auth = excluded.auth,
        origin = excluded.origin,
        platform = excluded.platform,
        user_agent = excluded.user_agent,
        last_seen_at = now(),
        failure_count = 0
  returning id into v_id;

  delete from public.push_subscriptions s
  where s.user_id = v_uid
    and s.id in (
      select o.id from public.push_subscriptions o
      where o.user_id = v_uid
      order by o.last_seen_at desc, o.created_at desc
      offset 10);

  return v_id;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text, text, text) to authenticated;

-- Turns push off for this device (the switch in the notification settings, sign-out).
create or replace function public.unregister_push_subscription(p_endpoint text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n   integer;
begin
  if v_uid is null then
    return false;
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = v_uid;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke all on function public.unregister_push_subscription(text) from public, anon;
grant execute on function public.unregister_push_subscription(text) to authenticated;

-- ---------------------------------------------------------------------------
-- notifications: push state
-- ---------------------------------------------------------------------------
-- Existing rows are history: never pushed. New rows are decided by the trigger below.
alter table public.notifications
  add column if not exists push_state text not null default 'skipped'
    check (push_state in ('pending', 'sent', 'skipped')),
  add column if not exists pushed_at timestamptz;

comment on column public.notifications.push_state is
  'NTF-03: pending = waiting for send-push; sent = pushed (pushed_at); skipped = inbox only (no device, too old, push off).';

create index if not exists notifications_push_pending_idx
  on public.notifications (created_at) where push_state = 'pending';

-- The client can only insert (user_id, kind, params, link, dedupe_key) – column grants of
-- 20261216000000 – so push_state is always set here, whoever inserts.
create or replace function private.notifications_set_push_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.push_state := case
    when exists (select 1 from public.push_subscriptions s where s.user_id = new.user_id) then 'pending'
    else 'skipped'
  end;
  new.pushed_at := null;
  return new;
end;
$$;

revoke all on function private.notifications_set_push_state() from public, anon, authenticated;

drop trigger if exists notifications_set_push_state on public.notifications;
create trigger notifications_set_push_state
  before insert on public.notifications
  for each row execute function private.notifications_set_push_state();

-- ---------------------------------------------------------------------------
-- scheduled_pushes – timers that end while the phone is locked (WRK-22, TSK-02)
-- ---------------------------------------------------------------------------
create table if not exists public.scheduled_pushes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('rest_done', 'focus_done')),
  fire_at     timestamptz not null,
  -- In-app route opened by a tap, e.g. '/tasks/focus'.
  link        text check (link is null or (link ~ '^/[A-Za-z0-9/_?=&.%-]*$' and char_length(link) <= 200)),
  created_at  timestamptz not null default now(),
  constraint scheduled_pushes_user_kind_key unique (user_id, kind)
);

comment on table public.scheduled_pushes is
  'WRK-22 / TSK-02: one pending timer push per user and kind. The app upserts it when a timer starts and deletes it when the timer is cancelled; send-push deletes it when it fires.';

create index if not exists scheduled_pushes_fire_idx on public.scheduled_pushes (fire_at);

alter table public.scheduled_pushes enable row level security;

-- A timer is at most a few hours away (focus session ≤ 90 min, rest ≤ 10 min).
drop policy if exists scheduled_pushes_owner_all on public.scheduled_pushes;
create policy scheduled_pushes_owner_all on public.scheduled_pushes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and fire_at > now() - interval '1 minute'
    and fire_at < now() + interval '6 hours');

-- Supabase's default privileges give new public tables ALL to authenticated (truncate, references,
-- trigger included): take that back first, then grant only what the app uses.
revoke all on public.scheduled_pushes from anon, authenticated;
grant select, insert, update, delete on public.scheduled_pushes to authenticated;
grant all on public.scheduled_pushes to service_role;

-- ---------------------------------------------------------------------------
-- Cron helper: is there anything for send-push to do in the next minute?
-- Lets the every-minute job skip the HTTP call when the queue is empty.
-- ---------------------------------------------------------------------------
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
           where s.fire_at < now() + interval '70 seconds');
$$;

revoke all on function private.push_work_due() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Run ONCE per environment after the functions are deployed and the VAPID secrets are set
-- (needs the Vault secrets of 20261113001000_close_day_cron.sql; see supabase/README.md §5b):
--
--   select cron.schedule(
--     'send-push-minutely',
--     '* * * * *',
--     $$ select private.invoke_edge_function('send-push', '{"source":"cron"}'::jsonb)
--        where private.push_work_due() $$
--   );
--
--   select cron.schedule(
--     'send-reminders-quarter-hourly',
--     '*/15 * * * *',
--     $$ select private.invoke_edge_function('send-reminders', '{"source":"cron"}'::jsonb)
--        where exists (select 1 from public.push_subscriptions) $$
--   );
--
-- To remove:  select cron.unschedule('send-push-minutely');
--             select cron.unschedule('send-reminders-quarter-hourly');
-- ---------------------------------------------------------------------------
