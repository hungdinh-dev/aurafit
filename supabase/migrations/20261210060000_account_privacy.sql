-- =============================================================================
-- Account, sessions & privacy – screens 55, 56, 58 (ACC-01, 02, 03, 05, 06, 07).
-- Mockups: docs/03-design/ui-preview/Account, Sessions, PrivacyData.dc.html.
--
--   1. consent_records      append-only consent log (ACC-07), owner reads + inserts
--   2. story sharing        "Story: Only me" (story_sharing = false) hides every shared
--                           meal from friends – enforced in the friend SELECT policies
--   3. auth_events          the user's own sign-in history (ACC-03), written only by
--                           security-definer functions from the caller's own sessions
--   4. sessions RPCs        my_sessions / revoke_my_session over auth.sessions (ACC-02)
--   5. account_deletions    30-day grace period before the account is erased (ACC-06);
--                           server-only writes (Edge Function delete-account)
--   6. export_my_data()     every row the caller owns as one JSON document (ACC-05);
--                           used by the Edge Function export-data
--   7. retention            auth_events older than 90 days are removed (cron, below)
--
-- Why a new auth_events table instead of reading auth.audit_log_entries:
--   - audit_log_entries is GoTrue-internal (format may change) and the project can turn
--     off writing it to the database (Auth → Audit Logs);
--   - it has no index on the actor (jsonb payload), so every history request would scan
--     the whole table – an easy DoS – and it holds every user's IP addresses, so a
--     security-definer reader is one filter bug away from leaking other users' data;
--   - it has no user agent (no device name).
--   auth_events holds only the caller's own rows (RLS select-only), is indexed, keeps a
--   masked IP (data minimisation) and is deleted after 90 days.
--
-- Functions that read the auth schema are plpgsql, so their bodies are resolved at call
-- time (the PGlite check in supabase/scripts has no auth.sessions).
-- Access: explicit grants like 20261210041000_data_api_grants.sql (default privileges
-- would otherwise give authenticated full DML on the new tables).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- 203.0.113.42 → 203.0.113.••• · 2001:db8:85a3::1 → 2001:db8:85a3::••• (never the full address).
create or replace function private.mask_ip(p_ip inet)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_ip is null then null
    when family(p_ip) = 4 then regexp_replace(host(network(set_masklen(p_ip, 24))), '\.0$', '.•••')
    else host(network(set_masklen(p_ip, 48))) || '•••'
  end;
$$;

revoke all on function private.mask_ip(inet) from public;

-- ---------------------------------------------------------------------------
-- 1. consent_records – append-only log; the current choice is the latest row per purpose.
--    Purposes (AdminPrivacy.dc.html "Mục đích"): health_data (required to use the app),
--    ai_photo_analysis, ai_quality_research (default off), analytics (default off),
--    story_sharing (default: friends see meals the user shares), marketing (default off).
-- ---------------------------------------------------------------------------
create table public.consent_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purpose        text not null check (purpose in ('health_data', 'ai_photo_analysis', 'ai_quality_research',
                                                  'analytics', 'story_sharing', 'marketing')),
  granted        boolean not null,
  -- Version of the consent text the user saw (e.g. '1.0').
  policy_version text not null check (policy_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$'),
  source         text not null default 'settings' check (source in ('onboarding', 'settings', 'prompt')),
  created_at     timestamptz not null default now()
);

comment on table public.consent_records is
  'ACC-07 consent log (Law 91/2025/QH15: health data is sensitive). Append-only: no update/delete.';

create index consent_records_user_purpose_idx on public.consent_records (user_id, purpose, created_at desc);

alter table public.consent_records enable row level security;

create policy consent_records_owner_select on public.consent_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy consent_records_owner_insert on public.consent_records
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.consent_records from anon;
revoke insert, update, delete, truncate on public.consent_records from authenticated;
grant select on public.consent_records to authenticated;
-- user_id comes from the default (auth.uid()), created_at from now(): clients cannot backdate.
grant insert (purpose, granted, policy_version, source) on public.consent_records to authenticated;
grant select, insert, update, delete on public.consent_records to service_role;

-- ---------------------------------------------------------------------------
-- 2. Story sharing (PrivacyData.dc.html "Story bữa ăn: Bạn bè / Chỉ mình tôi").
--    No record = friends see the meals the user marks as shared (today's behaviour).
-- ---------------------------------------------------------------------------
create or replace function private.story_sharing_allowed(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.granted from public.consent_records c
     where c.user_id = p_owner and c.purpose = 'story_sharing'
     order by c.created_at desc
     limit 1),
    true);
$$;

revoke all on function private.story_sharing_allowed(uuid) from public;
grant execute on function private.story_sharing_allowed(uuid) to authenticated, service_role;

-- Same policies as 20261113001200 / 20261210040000 + the story_sharing check.
drop policy if exists meal_entries_select on public.meal_entries;
create policy meal_entries_select on public.meal_entries
  for select to authenticated
  using (user_id = (select auth.uid())
         or (is_shared
             and local_date = private.user_today(user_id)
             and private.are_friends((select auth.uid()), user_id)
             and private.story_sharing_allowed(user_id)));

drop policy if exists meal_items_select on public.meal_items;
create policy meal_items_select on public.meal_items
  for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.meal_entries me
                    where me.id = meal_entry_id
                      and me.user_id <> (select auth.uid())
                      and me.is_shared
                      and me.local_date = private.user_today(me.user_id)
                      and private.are_friends((select auth.uid()), me.user_id)
                      and private.story_sharing_allowed(me.user_id)));

-- ---------------------------------------------------------------------------
-- 3. auth_events – one row per sign-in (= one auth.sessions row), kept 90 days.
-- ---------------------------------------------------------------------------
create table public.auth_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  session_id  uuid not null unique,
  event       text not null default 'sign_in' check (event in ('sign_in')),
  -- First authentication method of the session (auth.mfa_amr_claims): otp, oauth, magiclink, password…
  method      text check (char_length(method) <= 40),
  user_agent  text check (char_length(user_agent) <= 512),
  ip_masked   text check (char_length(ip_masked) <= 64),
  created_at  timestamptz not null,
  recorded_at timestamptz not null default now()
);

comment on table public.auth_events is
  'ACC-03 sign-in history of the user (screen 56). Written by private.record_sessions only; 90-day retention.';

create index auth_events_user_created_idx on public.auth_events (user_id, created_at desc);
create index auth_events_created_idx on public.auth_events (created_at);

alter table public.auth_events enable row level security;

create policy auth_events_owner_select on public.auth_events
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.auth_events from anon;
revoke insert, update, delete, truncate on public.auth_events from authenticated;
grant select on public.auth_events to authenticated;
grant select, insert, update, delete on public.auth_events to service_role;

-- Copies the user's live sessions into auth_events (idempotent per session).
create or replace function private.record_sessions(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.auth_events (user_id, session_id, method, user_agent, ip_masked, created_at)
  select s.user_id,
         s.id,
         (select left(a.authentication_method, 40) from auth.mfa_amr_claims a
          where a.session_id = s.id
          order by a.created_at
          limit 1),
         left(s.user_agent, 512),
         private.mask_ip(s.ip),
         coalesce(s.created_at, now())
  from auth.sessions s
  where s.user_id = p_user_id
  on conflict (session_id) do nothing;
end;
$$;

revoke all on function private.record_sessions(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. account_deletions – requests to erase the account after a grace period.
--    No FK to auth.users: the row stays as the record that the account was erased.
--    Written only by the Edge Function delete-account (service role) and by
--    public.record_sign_in (a new sign-in during the grace period restores the account).
-- ---------------------------------------------------------------------------
create table public.account_deletions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null,
  requested_at  timestamptz not null default now(),
  scheduled_for timestamptz not null,
  status        text not null default 'scheduled'
                  check (status in ('scheduled', 'cancelled', 'completed')),
  cancelled_at  timestamptz,
  completed_at  timestamptz,
  last_error    text check (char_length(last_error) <= 500),
  check (scheduled_for >= requested_at)
);

comment on table public.account_deletions is
  'ACC-06: account erasure requests (30-day grace). Purged by the Edge Function delete-account (cron).';

create unique index account_deletions_one_scheduled_idx on public.account_deletions (user_id) where status = 'scheduled';
create index account_deletions_due_idx on public.account_deletions (scheduled_for) where status = 'scheduled';
create index account_deletions_user_idx on public.account_deletions (user_id);

alter table public.account_deletions enable row level security;

create policy account_deletions_owner_select on public.account_deletions
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.account_deletions from anon;
revoke insert, update, delete, truncate on public.account_deletions from authenticated;
grant select on public.account_deletions to authenticated;
grant select, insert, update, delete on public.account_deletions to service_role;

-- ---------------------------------------------------------------------------
-- RPCs (security definer, caller = auth.uid(); current session = JWT `session_id`)
-- ---------------------------------------------------------------------------

-- Called by the app after a sign-in (src/lib/auth.ts). Records the caller's sessions in
-- the history and, if the caller signed in again after asking to delete the account,
-- cancels that deletion (PrivacyData.dc.html: "Đổi ý? Chỉ cần đăng nhập lại trước ngày đó.").
-- Only a session created after the request counts: the requesting device's own session was
-- revoked by delete-account, so its leftover access token cannot cancel the deletion.
create or replace function public.record_sign_in()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_session  uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_restored timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  perform private.record_sessions(v_uid);

  update public.account_deletions d
     set status = 'cancelled', cancelled_at = now()
   where d.user_id = v_uid
     and d.status = 'scheduled'
     and exists (select 1 from auth.sessions s
                 where s.id = v_session and s.user_id = v_uid and s.created_at > d.requested_at)
  returning d.scheduled_for into v_restored;

  return jsonb_build_object('restored', v_restored is not null, 'scheduled_for', v_restored);
end;
$$;

-- Devices signed in to the caller's account (screen 56 "Thiết bị").
create or replace function public.my_sessions()
returns table (
  id             uuid,
  created_at     timestamptz,
  last_active_at timestamptz,
  user_agent     text,
  ip_masked      text,
  method         text,
  is_current     boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  return query
    select s.id,
           s.created_at,
           greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'),
           left(s.user_agent, 512),
           private.mask_ip(s.ip),
           (select left(a.authentication_method, 40) from auth.mfa_amr_claims a
            where a.session_id = s.id
            order by a.created_at
            limit 1),
           coalesce(s.id = v_session, false)
    from auth.sessions s
    where s.user_id = v_uid
      and (s.not_after is null or s.not_after > now())
    order by coalesce(s.id = v_session, false) desc,
             greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') desc nulls last
    limit 50;
end;
$$;

-- Signs one OTHER device out: deleting the session revokes its refresh tokens (FK cascade);
-- its last access token stays valid until it expires (jwt_expiry, 1 hour). The current
-- session is refused – the app signs out locally for that.
create or replace function public.revoke_my_session(p_session_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_count   integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_session_id is null or p_session_id = v_session then
    raise exception 'cannot revoke the current session' using errcode = '22023';
  end if;

  -- Keep the sign-in in the history before its session row disappears.
  perform private.record_sessions(v_uid);

  delete from auth.sessions s where s.id = p_session_id and s.user_id = v_uid;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

-- Sign-in history of the last p_days (1–90, default 30) – screen 56 "Lịch sử".
create or replace function public.my_sign_in_history(p_days integer default 30)
returns table (
  id           uuid,
  session_id   uuid,
  signed_in_at timestamptz,
  method       text,
  user_agent   text,
  ip_masked    text,
  is_current   boolean,
  is_active    boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_days    integer := least(greatest(coalesce(p_days, 30), 1), 90);
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  perform private.record_sessions(v_uid);

  return query
    select e.id,
           e.session_id,
           e.created_at,
           e.method,
           e.user_agent,
           e.ip_masked,
           coalesce(e.session_id = v_session, false),
           exists (select 1 from auth.sessions s where s.id = e.session_id)
    from public.auth_events e
    where e.user_id = v_uid
      and e.created_at >= now() - make_interval(days => v_days)
    order by e.created_at desc
    limit 200;
end;
$$;

revoke all on function public.record_sign_in() from public, anon;
revoke all on function public.my_sessions() from public, anon;
revoke all on function public.revoke_my_session(uuid) from public, anon;
revoke all on function public.my_sign_in_history(integer) from public, anon;
grant execute on function public.record_sign_in() to authenticated, service_role;
grant execute on function public.my_sessions() to authenticated, service_role;
grant execute on function public.revoke_my_session(uuid) to authenticated, service_role;
grant execute on function public.my_sign_in_history(integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. export_my_data() – SECURITY INVOKER: RLS applies, and every query also filters on
--    the caller explicitly (friends' shared meals visible through RLS are not included).
--    Tables are discovered at run time: every base table in public with a user_id column
--    the caller may read, so tables added later are exported without changing this function.
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_out  jsonb := '{}'::jsonb;
  v_rows jsonb;
  r      record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  for r in
    select c.table_name::text as table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'user_id'
      and t.table_type = 'BASE TABLE'
      and has_table_privilege(format('public.%I', c.table_name), 'SELECT')
    order by 1
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.user_id = $1',
      r.table_name)
      into v_rows
      using v_uid;
    v_out := v_out || jsonb_build_object(r.table_name, v_rows);
  end loop;

  -- Tables owned through another column or a parent row.
  v_out := v_out || jsonb_build_object(
    'saved_food_items',
    (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb)
     from public.saved_food_items i
     join public.saved_foods f on f.id = i.saved_food_id
     where f.user_id = v_uid),
    'planned_exercises',
    (select coalesce(jsonb_agg(to_jsonb(pe)), '[]'::jsonb)
     from public.planned_exercises pe
     join public.planned_sessions ps on ps.id = pe.planned_session_id
     where ps.user_id = v_uid),
    'friendships',
    (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
     from public.friendships f
     where v_uid in (f.requester_id, f.addressee_id)),
    'invites',
    (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb)
     from public.invites i
     where i.inviter_id = v_uid),
    'duo_streaks',
    (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb)
     from public.duo_streaks d
     where v_uid in (d.user_a, d.user_b)));

  return v_out;
end;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. Retention: sign-in history older than 90 days (Sessions.dc.html "giữ 90 ngày").
-- ---------------------------------------------------------------------------
create or replace function private.cleanup_auth_events()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.auth_events where created_at < now() - interval '90 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.cleanup_auth_events() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Run ONCE per environment after the Edge Function delete-account is deployed and the
-- Vault secrets of 20261113001000_close_day_cron.sql exist (same reason as close-day:
-- a fresh project without secrets must still migrate cleanly):
--
--   select cron.schedule(
--     'auth-events-cleanup-daily',
--     '20 20 * * *',                     -- 03:20 Asia/Ho_Chi_Minh
--     $$ select private.cleanup_auth_events() $$
--   );
--
--   select cron.schedule(
--     'delete-account-purge-daily',
--     '40 20 * * *',                     -- 03:40 Asia/Ho_Chi_Minh
--     $$ select private.invoke_edge_function('delete-account', '{"source":"cron"}'::jsonb) $$
--   );
--
-- To remove:  select cron.unschedule('auth-events-cleanup-daily');
--             select cron.unschedule('delete-account-purge-daily');
-- ---------------------------------------------------------------------------
