-- =============================================================================
-- Cardio sessions + heart rate in health_samples (Cardio & nhịp tim report)
--
--   type 'cardio_session' – unit 'min', value = duration in minutes, start_at / end_at,
--                           metadata { activity, distance_m, avg_hr, max_hr, kcal, rpe, note }
--   type 'heart_rate'     – unit 'bpm', a spot heart-rate reading
--
-- The units 'min' and 'bpm' are already allowed by the unit check, so only the type list
-- and the (type, unit) pair check change. Both were created without a name in
-- 20261113000400_health_init.sql (Postgres called them health_samples_type_check and
-- health_samples_check), so they are found by what they check – the `type` column and the
-- 'sleep_session' literal – instead of by a guessed name. Running this file again is safe:
-- it drops and re-adds its own named constraints.
--
-- Nothing else reads these types yet: the local_date trigger uses start_at for every type
-- except sleep_session, close-day (supabase/functions/close-day/load.ts) and the
-- daily_summaries rollup filter health_samples by the types they know, and the
-- (user_id, type, local_date) index already covers the new queries.
-- =============================================================================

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
      and a.attname = 'type'
      and pg_get_constraintdef(con.oid) like '%sleep_session%'
  loop
    execute format('alter table public.health_samples drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.health_samples
  drop constraint if exists health_samples_cardio_session_range_check,
  drop constraint if exists health_samples_heart_rate_range_check;

alter table public.health_samples
  add constraint health_samples_type_check check (type in (
    'weight', 'water', 'sleep_session', 'steps', 'active_energy', 'resting_hr',
    'cardio_session', 'heart_rate')),
  -- Units stay canonical per type (README §1).
  add constraint health_samples_type_unit_check check ((type, unit) in (
    ('weight', 'kg'), ('water', 'ml'), ('sleep_session', 'min'), ('steps', 'count'),
    ('active_energy', 'kcal'), ('resting_hr', 'bpm'),
    ('cardio_session', 'min'), ('heart_rate', 'bpm'))),
  -- A session lasts more than 0 and at most 24 h; a heart rate is a plausible bpm.
  add constraint health_samples_cardio_session_range_check
    check (type <> 'cardio_session' or (value > 0 and value <= 1440)),
  add constraint health_samples_heart_rate_range_check
    check (type <> 'heart_rate' or value between 20 and 250);

comment on column public.health_samples.metadata is
  'Per-type extras: sleep_session { quality 1–5 }; cardio_session { activity, distance_m, avg_hr, max_hr, kcal, rpe 1–10, note }.';
