-- =============================================================================
-- The weekly rhythm: tasks of the week, the weekly meeting, the morning check-in (HLT-07 · PRG-07 · HLT-03)
--
--   weekly_plans             the 1 to 4 tasks a user picked for one week.
--   weekly_meetings          one row per finished weekly meeting: what was chosen for the next week.
--   intake_day_marks         "leave this day out" / "I logged everything" for one day of the food log.
--   health_samples.type      + 'feeling', 1 to 5, from the morning check-in.
--   decide_tdee_review()     + 'undo' within 24 hours of the answer.
--
-- The notification 'weekly_meeting' is in 20261229110000_notes.sql. Nothing here is read by close-day:
-- no score, XP or streak depends on these rows, so the app may write them itself. export_my_data()
-- picks the tables up by their user_id column; account deletion cascades from auth.users.
-- Re-running is safe.
--
-- Keep in sync with packages/core/src/coach (weeklyTasks.ts, weekReview.ts) and
-- packages/core/src/health/samples.ts.
-- =============================================================================

create table if not exists public.weekly_plans (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null,
  -- [{ "code": "protein_days", "target": 5 }, { "code": "bedtime", "target": 5, "atMin": 1395 }]
  tasks       jsonb not null,
  source      text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, week_start),
  constraint weekly_plans_monday_check check (extract(isodow from week_start) = 1),
  constraint weekly_plans_tasks_check check (
    case when jsonb_typeof(tasks) = 'array' then jsonb_array_length(tasks) between 1 and 4 else false end
    and octet_length(tasks::text) <= 1000),
  constraint weekly_plans_source_check check (source in ('edit', 'meeting'))
);

comment on table public.weekly_plans is
  'Tasks a user picked for one week (week_start = Monday). A week without a row goes on with the last tasks saved before it, else with the defaults of core weeklyTasks. Progress is worked out from the logs, never stored.';
comment on column public.weekly_plans.source is 'edit = changed by hand in the plan, meeting = set at the end of a weekly meeting.';

create table if not exists public.weekly_meetings (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start      date not null,
  choice          text not null,
  finding         text,
  finding_answer  text,
  facts           jsonb not null default '{}'::jsonb,
  completed_at    timestamptz not null default now(),
  primary key (user_id, week_start),
  constraint weekly_meetings_monday_check check (extract(isodow from week_start) = 1),
  constraint weekly_meetings_choice_check check (choice in ('keep', 'add', 'lighter', 'thin')),
  constraint weekly_meetings_finding_check
    check (finding in ('sleep_kcal', 'weekend_kcal', 'training_protein', 'training_sleep')),
  constraint weekly_meetings_finding_answer_check check (finding_answer in ('yes', 'no')),
  constraint weekly_meetings_facts_check check (jsonb_typeof(facts) = 'object' and octet_length(facts::text) <= 4096)
);

comment on table public.weekly_meetings is
  'One row per finished weekly meeting; week_start = Monday of the week it looked back on.';
comment on column public.weekly_meetings.choice is
  'For the next week: keep the tasks, add one, make them lighter, or pick one task after a week with too little data (thin).';
comment on column public.weekly_meetings.finding is
  'The pattern shown (core weekReview), an association and not a cause. finding_answer = did the user recognise it.';
comment on column public.weekly_meetings.facts is 'The numbers shown in the meeting, so that it reads the same later.';

create table if not exists public.intake_day_marks (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date  date not null,
  mark        text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, local_date),
  constraint intake_day_marks_mark_check check (mark in ('skip', 'complete'))
);

comment on table public.intake_day_marks is
  'What a user said about the food log of one day. Only for the daily burn estimate (weekly-review) and the weekly averages; never for the score, XP or the streak.';
comment on column public.intake_day_marks.mark is
  'skip = this day was not logged properly, leave it out. complete = little was eaten and all of it is logged.';

drop trigger if exists weekly_plans_set_updated_at on public.weekly_plans;
create trigger weekly_plans_set_updated_at
  before update on public.weekly_plans
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Owner only. A finished meeting and a week's tasks are changed, not deleted; a day mark can be taken off.
-- ---------------------------------------------------------------------------
alter table public.weekly_plans enable row level security;
alter table public.weekly_meetings enable row level security;
alter table public.intake_day_marks enable row level security;

drop policy if exists weekly_plans_owner_all on public.weekly_plans;
create policy weekly_plans_owner_all on public.weekly_plans
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists weekly_meetings_owner_all on public.weekly_meetings;
create policy weekly_meetings_owner_all on public.weekly_meetings
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists intake_day_marks_owner_all on public.intake_day_marks;
create policy intake_day_marks_owner_all on public.intake_day_marks
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Default privileges give new public tables everything to authenticated: take that back first.
revoke all on public.weekly_plans, public.weekly_meetings, public.intake_day_marks from anon, authenticated;
grant select, insert, update on public.weekly_plans, public.weekly_meetings to authenticated;
grant select, insert, update, delete on public.intake_day_marks to authenticated;
grant select, insert, update, delete on public.weekly_plans, public.weekly_meetings, public.intake_day_marks to service_role;

-- ---------------------------------------------------------------------------
-- health_samples: 'feeling' (1 = worn out … 5 = great), unit 'score' like 'mood'
-- ---------------------------------------------------------------------------
alter table public.health_samples
  drop constraint if exists health_samples_type_check,
  drop constraint if exists health_samples_type_unit_check,
  drop constraint if exists health_samples_feeling_range_check;

alter table public.health_samples
  add constraint health_samples_type_check check (type in (
    'weight', 'water', 'sleep_session', 'steps', 'active_energy', 'resting_hr',
    'cardio_session', 'heart_rate', 'blood_pressure', 'waist', 'lab_result', 'mood', 'feeling')),
  add constraint health_samples_type_unit_check check ((type, unit) in (
    ('weight', 'kg'), ('water', 'ml'), ('sleep_session', 'min'), ('steps', 'count'),
    ('active_energy', 'kcal'), ('resting_hr', 'bpm'),
    ('cardio_session', 'min'), ('heart_rate', 'bpm'),
    ('blood_pressure', 'mmHg'), ('waist', 'cm'),
    ('lab_result', 'mmol/L'), ('lab_result', '%'), ('lab_result', 'umol/L'),
    ('mood', 'score'), ('feeling', 'score'))),
  add constraint health_samples_feeling_range_check
    check (type <> 'feeling' or (value between 1 and 5 and value = trunc(value)));

-- ---------------------------------------------------------------------------
-- The answer to a proposal can be taken back for 24 hours: the proposal is open again. A target the
-- app wrote after "accepted" is not touched here; the app puts the old one back.
-- Returns true when something was stored; false when no proposal with this id fits.
-- ---------------------------------------------------------------------------
create or replace function public.decide_tdee_review(p_id uuid, p_decision text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'declined', 'undo') then
    raise exception 'decide_tdee_review: decision must be accepted, declined or undo' using errcode = '22023';
  end if;
  if p_decision = 'undo' then
    update public.tdee_reviews r set decision = null, decided_at = null
    where r.id = p_id and r.user_id = (select auth.uid()) and r.status = 'proposed'
      and r.decision is not null and r.decided_at > now() - interval '24 hours';
  else
    update public.tdee_reviews r set decision = p_decision, decided_at = now()
    where r.id = p_id and r.user_id = (select auth.uid()) and r.status = 'proposed' and r.decision is null;
  end if;
  return found;
end;
$$;

revoke all on function public.decide_tdee_review(uuid, text) from public, anon;
grant execute on function public.decide_tdee_review(uuid, text) to authenticated, service_role;
