-- =============================================================================
-- Body composition reports (HLT-15 · PRG-09)
--
--   body_scans – one row per sheet from a body-composition device (InBody, VISBODY, other).
--
-- One row per sheet instead of many health_samples rows: a sheet is edited, deleted and compared
-- as a whole, and its numbers can check each other. The name, phone number and e-mail printed on
-- a sheet are never stored.
--
-- Owner-only (friends never read it). export_my_data() picks the table up by its user_id column;
-- account deletion cascades from auth.users. Re-running is safe.
-- =============================================================================

create table if not exists public.body_scans (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_at              timestamptz not null,
  local_date               date not null,
  device_brand             text not null check (char_length(device_brand) between 1 and 40),
  device_model             text not null default '' check (char_length(device_model) <= 40),
  input_method             text not null default 'manual' check (input_method in ('manual', 'photo', 'pdf')),
  height_cm                numeric(4,1) check (height_cm between 80 and 250),

  weight_kg                numeric(5,2) not null check (weight_kg between 25 and 350),
  body_fat_mass_kg         numeric(5,2) check (body_fat_mass_kg between 0 and 250),
  body_fat_pct             numeric(4,1) check (body_fat_pct between 1 and 75),
  fat_free_mass_kg         numeric(5,2) check (fat_free_mass_kg between 10 and 250),
  skeletal_muscle_mass_kg  numeric(5,2) check (skeletal_muscle_mass_kg between 5 and 150),
  soft_lean_mass_kg        numeric(5,2) check (soft_lean_mass_kg between 10 and 250),
  total_body_water_kg      numeric(5,2) check (total_body_water_kg between 5 and 200),
  protein_kg               numeric(5,2) check (protein_kg between 1 and 60),
  mineral_kg               numeric(4,2) check (mineral_kg between 0.5 and 20),
  bmr_kcal                 integer      check (bmr_kcal between 500 and 6000),
  visceral_fat_level       numeric(4,1) check (visceral_fat_level between 0 and 60),
  waist_hip_ratio          numeric(3,2) check (waist_hip_ratio between 0.4 and 2),
  device_score             numeric(4,1) check (device_score between 0 and 200),

  -- { "right_arm": { "muscle_kg": 3.12, "fat_kg": 0.8 }, "left_arm": …, "trunk": …, "right_leg": …, "left_leg": … }
  segments                 jsonb not null default '{}'::jsonb check (jsonb_typeof(segments) = 'object'),
  -- { "calculated": ["body_fat_mass_kg", …] } – main numbers the app worked out because the field was empty.
  extras                   jsonb not null default '{}'::jsonb check (jsonb_typeof(extras) = 'object'),
  -- { "meal": "over_4h" | "2_4h" | "under_2h", "training": "before" | "after" | "none", "creatine": true }
  conditions               jsonb not null default '{}'::jsonb check (jsonb_typeof(conditions) = 'object'),
  note                     text check (char_length(note) <= 300),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),

  -- The same sheet is not saved twice.
  constraint body_scans_sheet_unique unique (user_id, device_brand, measured_at)
);

comment on table public.body_scans is
  'One row per body-composition sheet (HLT-15). Device numbers are estimates; the app never stores the name, phone or e-mail printed on the sheet.';
comment on column public.body_scans.fat_free_mass_kg is 'Fat-free mass (InBody FFM, VISBODY "Khối lượng nạc").';
comment on column public.body_scans.skeletal_muscle_mass_kg is 'Skeletal muscle mass (InBody SMM, VISBODY "Cơ xương"). Not soft lean mass.';
comment on column public.body_scans.soft_lean_mass_kg is 'Soft lean mass (VISBODY "Khối lượng cơ"). Never compared with skeletal muscle mass.';

create index if not exists body_scans_user_date_idx on public.body_scans (user_id, measured_at desc);

drop trigger if exists body_scans_set_updated_at on public.body_scans;
create trigger body_scans_set_updated_at
  before update on public.body_scans
  for each row execute function private.set_updated_at();

alter table public.body_scans enable row level security;

drop policy if exists body_scans_owner_all on public.body_scans;
create policy body_scans_owner_all on public.body_scans
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit Data API grants (20261210041000_data_api_grants.sql); RLS decides the rows.
grant select, insert, update, delete on public.body_scans to authenticated, service_role;
revoke all on public.body_scans from anon;
