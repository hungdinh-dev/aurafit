-- =============================================================================
-- Which screens are opened, and what breaks (ADM-02)
--
--   usage_events – one row per opened screen, named action or error of a signed-in user.
--
-- `name` is a route pattern (`exercises/[slug]`) or a fixed action code, never an id. `detail` only
-- exists for errors: error name, cleaned message and first code line. No food, weight, note, search
-- text or address is ever stored. close-day deletes rows older than 180 days; account deletion
-- cascades; export_my_data() picks the table up by its user_id column. Re-running is safe.
-- =============================================================================

create table if not exists public.usage_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('screen', 'action', 'error')),
  name        text not null check (name ~ '^[A-Za-z0-9_()./:\[\]-]{1,80}$'),
  detail      text check (char_length(detail) <= 300),
  app_version text not null default '' check (char_length(app_version) <= 40),
  created_at  timestamptz not null default now(),
  constraint usage_events_detail_errors_check check (detail is null or kind = 'error')
);

comment on table public.usage_events is
  'Screens opened, named actions and errors (ADM-02). Route patterns and codes only: never food, weight, notes or typed text. Kept 180 days.';

create index if not exists usage_events_created_idx on public.usage_events (created_at);
create index if not exists usage_events_user_created_idx on public.usage_events (user_id, created_at desc);

alter table public.usage_events enable row level security;

drop policy if exists usage_events_owner_insert on public.usage_events;
create policy usage_events_owner_insert on public.usage_events
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists usage_events_owner_select on public.usage_events;
create policy usage_events_owner_select on public.usage_events
  for select to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.usage_events to service_role;
grant select, insert on public.usage_events to authenticated;
revoke update, delete, truncate on public.usage_events from authenticated;
revoke all on public.usage_events from anon;
