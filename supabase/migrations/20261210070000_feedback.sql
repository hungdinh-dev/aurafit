-- =============================================================================
-- feedback – "Gửi phản hồi" on the Help & feedback screen (screen 60, HLP-01,
-- Help.dc.html). Table shape: docs/01-discovery/research/03-admin-quan-tri.md §c
-- (`feedback`: id, user_id, kind bug | idea | ai_wrong, meal_entry_id, body,
-- app_version, platform, created_at – "người dùng chỉ được insert").
--
-- Access:
--   * authenticated users may INSERT their own rows only (RLS + column grants);
--     no SELECT / UPDATE / DELETE policy, so nobody reads feedback through the
--     Data API – support reads it in the Supabase Dashboard (service role) and,
--     later, through the admin-api Edge Function (ADM-16).
--   * user_id / created_at are not client-writable (column grants) and default
--     to auth.uid() / now(); the client may send its own `id` so it can show a
--     reference code without needing SELECT (insert uses return=minimal).
--   * at most 20 rows per user per 24 h (trigger) and 1 000 characters per body.
-- Stored context is limited to app version, platform and UI language – no device
-- identifiers, no health data.
-- Until this is applied (and @aurafit/db types regenerated) the app treats the
-- missing table as "unavailable" and offers share / copy instead
-- (apps/mobile/src/features/help/api.ts).
-- =============================================================================

create table public.feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('idea', 'bug', 'ai_wrong')),
  body          text not null check (char_length(body) between 1 and 1000 and btrim(body) <> ''),
  dish_name     text check (char_length(dish_name) <= 120),
  meal_entry_id uuid references public.meal_entries (id) on delete set null,
  app_version   text not null check (char_length(app_version) between 1 and 40),
  platform      text not null check (platform in ('ios', 'android', 'web')),
  locale        text check (locale in ('vi', 'en')),
  created_at    timestamptz not null default now()
);

comment on table public.feedback is
  'HLP-01 user feedback (idea / bug / wrong AI nutrition). Users insert only; read by support with the service role.';
comment on column public.feedback.dish_name is 'Dish the user reports as wrong (kind = ai_wrong), free text ≤ 120.';
comment on column public.feedback.meal_entry_id is 'Optional meal the report is about (must belong to the reporter).';
comment on column public.feedback.app_version is 'expo config version of the client that sent it, e.g. 0.1.0.';

create index feedback_user_created_idx on public.feedback (user_id, created_at desc);
create index feedback_created_idx on public.feedback (created_at desc);
create index feedback_meal_entry_idx on public.feedback (meal_entry_id) where meal_entry_id is not null;

-- Rate limit: 20 rows per user per rolling 24 h. SECURITY DEFINER because the
-- inserting user cannot SELECT feedback rows (no select policy).
create or replace function private.feedback_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.feedback f
    where f.user_id = new.user_id and f.created_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'feedback_rate_limited' using errcode = 'P0001', hint = 'At most 20 feedback messages per 24 hours.';
  end if;
  return new;
end;
$$;

revoke all on function private.feedback_rate_limit() from public;

create trigger feedback_rate_limit
  before insert on public.feedback
  for each row execute function private.feedback_rate_limit();

-- RLS ---------------------------------------------------------------------------
alter table public.feedback enable row level security;

create policy feedback_owner_insert on public.feedback
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      meal_entry_id is null
      or exists (
        select 1 from public.meal_entries m
        where m.id = meal_entry_id and m.user_id = (select auth.uid())
      )
    )
  );

-- Grants (see 20261210041000_data_api_grants.sql: default privileges would give
-- authenticated full DML and anon SELECT on this new table) -----------------------
revoke all on public.feedback from anon, authenticated;
grant insert (id, kind, body, dish_name, meal_entry_id, app_version, platform, locale)
  on public.feedback to authenticated;
grant select, insert, update, delete on public.feedback to service_role;
