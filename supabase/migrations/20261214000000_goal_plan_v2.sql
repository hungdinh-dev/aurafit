-- =============================================================================
-- Goal plan v2 (NUT-17 · NUT-18 · PRG-07)
--
--   1. goal_type gains 'recomp' ("Giảm mỡ, tăng cơ": small deficit + regular weight training,
--      protein 2.2 g/kg) on goals and programs.
--   2. goals.pace gains 'hard' ("Cấp tốc": 1 % of body weight per week, fat loss only,
--      BMI >= 23, at most 12 weeks then a 2-week diet break – enforced by @aurafit/core).
--   3. goals.target_date: optional deadline for the target weight ("Muốn đạt trước khi nào?").
--      NULL = no deadline ("Không vội"); existing goals keep NULL.
--
-- Pace values now mean a share of body weight per week (core computes the kcal); the stored
-- values keep their names, so existing rows stay valid. No SQL function, trigger or RPC
-- switches on goal_type / pace (export_my_data copies rows as they are).
-- Re-running is safe: inline (unnamed) checks are found by definition and dropped, the named
-- ones with "if exists".
-- =============================================================================

-- 1–2. Drop the old inline checks on goals.goal_type, goals.pace and programs.goal_type -------
do $$
declare
  c record;
begin
  for c in
    select con.conrelid::regclass as tbl, con.conname
    from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.contype = 'c'
      and (
        (con.conrelid = 'public.goals'::regclass and a.attname in ('goal_type', 'pace'))
        or (con.conrelid = 'public.programs'::regclass and a.attname = 'goal_type')
      )
      and array_length(con.conkey, 1) = 1
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end
$$;

alter table public.goals
  drop constraint if exists goals_goal_type_check,
  drop constraint if exists goals_pace_check;

alter table public.programs
  drop constraint if exists programs_goal_type_check;

alter table public.goals
  add constraint goals_goal_type_check
    check (goal_type in ('lose_fat', 'recomp', 'maintain', 'gain_muscle')),
  add constraint goals_pace_check
    check (pace in ('slow', 'medium', 'fast', 'hard', 'auto'));

alter table public.programs
  add constraint programs_goal_type_check
    check (goal_type in ('lose_fat', 'recomp', 'maintain', 'gain_muscle'));

-- 3. Deadline ----------------------------------------------------------------------------
alter table public.goals
  add column if not exists target_date date;

alter table public.goals
  drop constraint if exists goals_target_date_check;

alter table public.goals
  add constraint goals_target_date_check
    check (target_date is null or (target_weight_kg is not null and target_date > effective_from));

comment on column public.goals.goal_type is
  'lose_fat | recomp (fat loss + muscle gain) | maintain | gain_muscle.';
comment on column public.goals.pace is
  'slow | medium | fast | hard | auto. Share of body weight per week: loss 0.25/0.5/0.75/1 %, gain 0.1/0.25/0.5 %; hard = fat loss only (core).';
comment on column public.goals.target_date is
  'Optional deadline for target_weight_kg (NUT-17). NULL = no deadline.';
