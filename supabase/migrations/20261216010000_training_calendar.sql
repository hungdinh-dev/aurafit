-- =============================================================================
-- Flexible training calendar (WRK-23 lịch tuần / tháng, WRK-24 đổi lịch ngày)
--
-- planned_sessions only know (week_no, day_of_week) – or rotation_index in rotation mode – so a
-- concrete date is derived from programs.started_on in the app (packages/core workout/calendar).
-- Two owner-only tables add what the user changes on top of that plan:
--
--   training_day_overrides – one row per changed local date. `kind` is what happened that day
--     (moved / skipped / sport / rest / swap), `action` how the planned session is handled:
--       replace – the session is dropped (e.g. the football match counts as the session)
--       shift   – the session and every later one move one training day later
--       lighter – the session stays, with 1 set less per exercise
--       keep    – the session stays as planned (only the activity is noted)
--       move    – the session goes to `to_date`
--       swap    – the session trades places with the one planned on `to_date`
--     Rows saved together (busy for several days) share a batch_id so undo removes them as one.
--     Undo = delete the row(s).
--
--   recurring_activities – fixed weekly sports ("đá bóng thứ 5"): weekday, sport, duration,
--     intensity and the default handling of a session that falls on that day. A date with its own
--     override wins over the recurring rule.
-- =============================================================================

create table if not exists public.training_day_overrides (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id         uuid references public.programs (id) on delete cascade,
  local_date         date not null,
  kind               text not null check (kind in ('moved', 'skipped', 'sport', 'rest', 'swap')),
  action             text not null default 'keep'
                       check (action in ('replace', 'shift', 'lighter', 'keep', 'move', 'swap')),
  -- local_date is the changed day (the "from" date); to_date the other day of a move / swap.
  -- The planned session that was on local_date when the change was made (for display only).
  planned_session_id uuid references public.planned_sessions (id) on delete set null,
  to_date            date,
  -- Sport code (football, badminton …) or 'mobility' for light cardio + stretching.
  sport              text check (sport is null or sport ~ '^[a-z_]{2,32}$'),
  minutes            integer check (minutes is null or minutes between 5 and 600),
  intensity          text check (intensity is null or intensity in ('light', 'moderate', 'hard')),
  batch_id           uuid,
  note               text check (note is null or char_length(note) <= 280),
  created_at         timestamptz not null default now(),
  constraint training_day_overrides_user_date_key unique (user_id, local_date),
  constraint training_day_overrides_target_check check (
    (action in ('move', 'swap')) = (to_date is not null)
  )
);

comment on table public.training_day_overrides is
  'WRK-24: per-date changes to the training plan (sport, busy, tired, swap). Undo = delete. Owner-only.';

create index if not exists training_day_overrides_batch_idx
  on public.training_day_overrides (user_id, batch_id) where batch_id is not null;

alter table public.training_day_overrides enable row level security;

drop policy if exists training_day_overrides_owner_all on public.training_day_overrides;
create policy training_day_overrides_owner_all on public.training_day_overrides
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.training_day_overrides to authenticated;
grant all on public.training_day_overrides to service_role;
revoke all on public.training_day_overrides from anon;

create table if not exists public.recurring_activities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 1 = Monday … 7 = Sunday (same as planned_sessions.day_of_week).
  weekday     smallint not null check (weekday between 1 and 7),
  sport       text not null check (sport ~ '^[a-z_]{2,32}$'),
  minutes     integer not null check (minutes between 5 and 600),
  intensity   text not null default 'moderate' check (intensity in ('light', 'moderate', 'hard')),
  action      text not null default 'keep' check (action in ('replace', 'shift', 'lighter', 'keep')),
  starts_on   date not null default current_date,
  ends_on     date,
  created_at  timestamptz not null default now(),
  constraint recurring_activities_range_check check (ends_on is null or ends_on >= starts_on)
);

comment on table public.recurring_activities is
  'WRK-24: fixed weekly sports and how a planned session on that weekday is handled. Owner-only.';

create index if not exists recurring_activities_user_idx on public.recurring_activities (user_id, weekday);

alter table public.recurring_activities enable row level security;

drop policy if exists recurring_activities_owner_all on public.recurring_activities;
create policy recurring_activities_owner_all on public.recurring_activities
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.recurring_activities to authenticated;
grant all on public.recurring_activities to service_role;
revoke all on public.recurring_activities from anon;
