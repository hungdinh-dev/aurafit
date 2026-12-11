-- Exercise favourites (library v2, 12/2026)
--
-- Each account keeps its own list of favourite exercises so the library can show them first
-- and the user does not have to search again before every workout. Keyed by slug (unique,
-- stable) so the app does not need the slug ↔ id map for this list. Owner-only.

create table if not exists public.exercise_favorites (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_slug text not null references public.exercises (slug) on update cascade on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, exercise_slug)
);

comment on table public.exercise_favorites is 'Favourite exercises per account (exercise library). Owner-only.';

alter table public.exercise_favorites enable row level security;

drop policy if exists exercise_favorites_owner_all on public.exercise_favorites;
create policy exercise_favorites_owner_all on public.exercise_favorites
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, delete on public.exercise_favorites to authenticated;
grant all on public.exercise_favorites to service_role;
revoke all on public.exercise_favorites from anon;
