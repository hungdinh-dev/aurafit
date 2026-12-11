-- =============================================================================
-- Health tracking v2
--
--   1. Food logs: saturated fat, cholesterol, caffeine, alcohol per item. All NULLABLE:
--      NULL = unknown (meals logged before this migration, quick add, foods without data),
--      so day totals can say "no data for N items" instead of counting them as 0.
--   2. health_samples: blood pressure, waist, lab results (blood lipids, glucose, HbA1c,
--      uric acid) and mood check-ins. Same owner-only RLS as weight / sleep (friends never
--      read health_samples).
--   3. supplements + supplement_logs: supplements / medicines the user takes on a schedule
--      ("omega-3, 2×/day after meals") and each dose taken or skipped. Owner-only.
--   4. profiles.cholesterol_limit_mg: optional personal daily limit (no default; dietary
--      guidelines no longer set a number for everyone).
--
-- export_my_data() picks up the new tables by their user_id column; account deletion
-- cascades from auth.users. Re-running is safe (if not exists / drop … if exists).
-- =============================================================================

-- 1. Extra nutrients -----------------------------------------------------------
alter table public.meal_items
  add column if not exists sat_fat_g      numeric(6,1) check (sat_fat_g >= 0),
  add column if not exists cholesterol_mg integer      check (cholesterol_mg >= 0),
  add column if not exists caffeine_mg    integer      check (caffeine_mg >= 0),
  add column if not exists alcohol_g      numeric(6,1) check (alcohol_g >= 0);

alter table public.saved_foods
  add column if not exists sat_fat_g      numeric(6,1) check (sat_fat_g >= 0),
  add column if not exists cholesterol_mg integer      check (cholesterol_mg >= 0),
  add column if not exists caffeine_mg    integer      check (caffeine_mg >= 0),
  add column if not exists alcohol_g      numeric(6,1) check (alcohol_g >= 0);

alter table public.saved_food_items
  add column if not exists sat_fat_g      numeric(6,1) check (sat_fat_g >= 0),
  add column if not exists cholesterol_mg integer      check (cholesterol_mg >= 0),
  add column if not exists caffeine_mg    integer      check (caffeine_mg >= 0),
  add column if not exists alcohol_g      numeric(6,1) check (alcohol_g >= 0);

alter table public.barcode_products
  add column if not exists sat_fat_g_100g      numeric(6,2) check (sat_fat_g_100g >= 0),
  add column if not exists cholesterol_mg_100g numeric(8,2) check (cholesterol_mg_100g >= 0),
  add column if not exists caffeine_mg_100g    numeric(8,2) check (caffeine_mg_100g >= 0),
  add column if not exists alcohol_g_100g      numeric(6,2) check (alcohol_g_100g >= 0);

comment on column public.meal_items.sat_fat_g is 'Saturated fat, g. NULL = unknown (not 0).';
comment on column public.meal_items.cholesterol_mg is 'Dietary cholesterol, mg. NULL = unknown (not 0).';
comment on column public.meal_items.caffeine_mg is 'Caffeine, mg. NULL = unknown (not 0).';
comment on column public.meal_items.alcohol_g is 'Pure alcohol (ethanol), g. NULL = unknown (not 0).';

-- 2. New health_samples types ---------------------------------------------------
-- The type / unit / (type, unit) checks were replaced by named ones in
-- 20261211000000_cardio_sessions.sql, except the plain unit list from health_init,
-- which is found by what it checks (the `unit` column and the 'bpm' literal).
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.health_samples'::regclass
      and con.contype = 'c'
      and a.attname = 'unit'
      and array_length(con.conkey, 1) = 1
      and pg_get_constraintdef(con.oid) like '%bpm%'
  loop
    execute format('alter table public.health_samples drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.health_samples
  drop constraint if exists health_samples_type_check,
  drop constraint if exists health_samples_type_unit_check,
  drop constraint if exists health_samples_unit_list_check,
  drop constraint if exists health_samples_blood_pressure_range_check,
  drop constraint if exists health_samples_waist_range_check,
  drop constraint if exists health_samples_mood_range_check,
  drop constraint if exists health_samples_lab_result_test_check;

alter table public.health_samples
  add constraint health_samples_unit_list_check check (unit in (
    'kg', 'ml', 'min', 'count', 'kcal', 'bpm', 'mmHg', 'cm', 'mmol/L', '%', 'umol/L', 'score')),
  add constraint health_samples_type_check check (type in (
    'weight', 'water', 'sleep_session', 'steps', 'active_energy', 'resting_hr',
    'cardio_session', 'heart_rate', 'blood_pressure', 'waist', 'lab_result', 'mood')),
  -- Units stay canonical per type (README §1). Lab results: mmol/L (lipids, glucose),
  -- % (HbA1c, NGSP) or µmol/L (uric acid); the app converts mg/dL on entry.
  add constraint health_samples_type_unit_check check ((type, unit) in (
    ('weight', 'kg'), ('water', 'ml'), ('sleep_session', 'min'), ('steps', 'count'),
    ('active_energy', 'kcal'), ('resting_hr', 'bpm'),
    ('cardio_session', 'min'), ('heart_rate', 'bpm'),
    ('blood_pressure', 'mmHg'), ('waist', 'cm'),
    ('lab_result', 'mmol/L'), ('lab_result', '%'), ('lab_result', 'umol/L'),
    ('mood', 'score'))),
  -- blood_pressure: value = systolic, metadata.diastolic required.
  add constraint health_samples_blood_pressure_range_check
    check (type <> 'blood_pressure' or (
      value between 50 and 300
      and (metadata ->> 'diastolic') is not null
      and (metadata ->> 'diastolic')::numeric between 30 and 200)),
  add constraint health_samples_waist_range_check
    check (type <> 'waist' or value between 30 and 250),
  add constraint health_samples_mood_range_check
    check (type <> 'mood' or value between 1 and 5),
  add constraint health_samples_lab_result_test_check
    check (type <> 'lab_result' or (metadata ->> 'test') in (
      'total_cholesterol', 'ldl', 'hdl', 'triglycerides', 'fasting_glucose', 'hba1c', 'uric_acid'));

comment on column public.health_samples.metadata is
  'Per-type extras: sleep_session { quality 1–5 }; cardio_session { activity, distance_m, avg_hr, max_hr, kcal, rpe 1–10, note }; '
  'blood_pressure { diastolic, pulse, arm, note }; lab_result { test, entered_value, entered_unit, ref_low, ref_high, lab, note }; '
  'mood { stress 1–5, note }; waist { note }.';

-- 3. Supplements -----------------------------------------------------------------
create table if not exists public.supplements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  kind           text not null default 'supplement' check (kind in ('supplement', 'medicine')),
  -- What one dose is, as the user describes it: "1 viên", "2 viên", "1 gói".
  dose_amount    numeric(6,2) not null default 1 check (dose_amount > 0 and dose_amount <= 100),
  dose_unit      text not null default 'capsule' check (dose_unit in ('capsule', 'tablet', 'sachet', 'ml', 'drop', 'scoop', 'other')),
  -- Active ingredients per dose (optional): [{ "name": "EPA", "amount": 180, "unit": "mg" }].
  ingredients    jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),
  -- When to take it: [{ "key": "after_breakfast", "time": "08:00" }, …] (1–6 doses a day).
  doses          jsonb not null check (jsonb_typeof(doses) = 'array' and jsonb_array_length(doses) between 1 and 6),
  -- Every day, or only these ISO weekdays (1 = Monday … 7 = Sunday).
  weekdays       smallint[] check (weekdays is null or (weekdays <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(weekdays) between 1 and 7)),
  -- Units left when the count was last set; the app subtracts the doses taken since then.
  stock_count    numeric(7,1) check (stock_count >= 0),
  stock_set_at   timestamptz,
  remind         boolean not null default true,
  note           text check (char_length(note) <= 300),
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.supplements is 'Supplements / medicines taken on a schedule (health tracking v2). The app records doses; it gives no dosing advice.';

create index if not exists supplements_user_idx on public.supplements (user_id) where archived_at is null;

drop trigger if exists supplements_set_updated_at on public.supplements;
create trigger supplements_set_updated_at
  before update on public.supplements
  for each row execute function private.set_updated_at();

create table if not exists public.supplement_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  supplement_id  uuid not null references public.supplements (id) on delete cascade,
  local_date     date not null,
  dose_key       text not null check (char_length(dose_key) between 1 and 40),
  status         text not null default 'taken' check (status in ('taken', 'skipped')),
  taken_at       timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  unique (supplement_id, local_date, dose_key)
);

create index if not exists supplement_logs_user_date_idx on public.supplement_logs (user_id, local_date);

-- A log must belong to one of the user's own supplements.
create or replace function private.supplement_logs_check_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.supplements s where s.id = new.supplement_id and s.user_id = new.user_id) then
    raise exception 'supplement does not belong to user' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists supplement_logs_check_owner on public.supplement_logs;
create trigger supplement_logs_check_owner
  before insert or update on public.supplement_logs
  for each row execute function private.supplement_logs_check_owner();

alter table public.supplements enable row level security;
alter table public.supplement_logs enable row level security;

drop policy if exists supplements_owner_all on public.supplements;
create policy supplements_owner_all on public.supplements
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists supplement_logs_owner_all on public.supplement_logs;
create policy supplement_logs_owner_all on public.supplement_logs
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit Data API grants (20261210041000_data_api_grants.sql); RLS decides the rows.
grant select, insert, update, delete on public.supplements, public.supplement_logs to authenticated, service_role;
revoke all on public.supplements, public.supplement_logs from anon;

-- 4. Personal cholesterol limit ---------------------------------------------------
alter table public.profiles
  add column if not exists cholesterol_limit_mg integer check (cholesterol_limit_mg between 50 and 1000);

comment on column public.profiles.cholesterol_limit_mg is
  'Optional personal daily dietary cholesterol limit (mg), e.g. advised by a doctor. NULL = no limit shown.';

grant update (cholesterol_limit_mg) on public.profiles to authenticated;
