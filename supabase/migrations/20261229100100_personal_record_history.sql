-- =============================================================================
-- Personal records are written at last (WRK-07)
--
--   personal_records.is_first     the first value of its kind for an exercise: a starting point,
--                                 not something to celebrate.
--   replace_personal_records()    records are derived data: close-day rebuilds the rows of the
--                                 exercises trained lately from their sets (core
--                                 `buildPersonalRecords`), so edited and late sets correct them.
--
-- `progression_level` rows are never touched. Re-running is safe.
-- =============================================================================

alter table public.personal_records add column if not exists is_first boolean not null default false;

comment on table public.personal_records is
  'Every new best per session, exercise and kind, oldest first. Derived from set_logs by close-day; clients only read.';
comment on column public.personal_records.is_first is
  'First value of its kind for the exercise (nothing to compare with). Not counted or shown as a new record.';

create index if not exists personal_records_user_achieved_idx on public.personal_records (user_id, achieved_at desc);

create or replace function public.replace_personal_records(p_user uuid, p_exercises uuid[], p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_user is null or p_exercises is null or cardinality(p_exercises) = 0 then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('personal_records:' || p_user::text));

  delete from public.personal_records r
  where r.user_id = p_user and r.exercise_id = any (p_exercises) and r.kind <> 'progression_level';

  insert into public.personal_records (user_id, exercise_id, kind, value, set_log_id, achieved_at, is_first)
  select p_user, (x ->> 'exercise_id')::uuid, x ->> 'kind', (x ->> 'value')::numeric,
         (x ->> 'set_log_id')::uuid, (x ->> 'achieved_at')::timestamptz, coalesce((x ->> 'is_first')::boolean, false)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as x
  where (x ->> 'exercise_id')::uuid = any (p_exercises) and x ->> 'kind' <> 'progression_level';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.replace_personal_records(uuid, uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.replace_personal_records(uuid, uuid[], jsonb) to service_role;
