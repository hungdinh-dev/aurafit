-- =============================================================================
-- Fix export_my_data() (20261210060000_account_privacy.sql, ACC-05).
--
-- The table loop read information_schema and filtered with
--   has_table_privilege(format('public.%I', c.table_name), 'SELECT')
-- Postgres may evaluate that check before `c.table_schema = 'public'`, so it was called
-- for tables of other schemas (e.g. auth.saml_providers) under the name public.<table>,
-- which does not exist, and every export failed with 42P01.
--
-- The loop now reads pg_catalog and checks the privilege by table oid, which cannot
-- name a missing relation. Same result set: base / partitioned tables in public with a
-- live user_id column that the caller may SELECT. Everything else is unchanged.
-- =============================================================================

create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_out  jsonb := '{}'::jsonb;
  v_rows jsonb;
  r      record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  for r in
    select c.relname::text as table_name
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a
      on a.attrelid = c.oid and a.attname = 'user_id' and a.attnum > 0 and not a.attisdropped
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and pg_catalog.has_table_privilege(c.oid, 'SELECT')
    order by 1
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.user_id = $1',
      r.table_name)
      into v_rows
      using v_uid;
    v_out := v_out || jsonb_build_object(r.table_name, v_rows);
  end loop;

  -- Tables owned through another column or a parent row.
  v_out := v_out || jsonb_build_object(
    'saved_food_items',
    (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb)
     from public.saved_food_items i
     join public.saved_foods f on f.id = i.saved_food_id
     where f.user_id = v_uid),
    'planned_exercises',
    (select coalesce(jsonb_agg(to_jsonb(pe)), '[]'::jsonb)
     from public.planned_exercises pe
     join public.planned_sessions ps on ps.id = pe.planned_session_id
     where ps.user_id = v_uid),
    'friendships',
    (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
     from public.friendships f
     where v_uid in (f.requester_id, f.addressee_id)),
    'invites',
    (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb)
     from public.invites i
     where i.inviter_id = v_uid),
    'duo_streaks',
    (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb)
     from public.duo_streaks d
     where v_uid in (d.user_a, d.user_b)));

  return v_out;
end;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;
