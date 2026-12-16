alter table public.food_catalog
 alter column protein_g drop not null,
 alter column carb_g drop not null,
 alter column fat_g drop not null,
 add column legacy_visible boolean not null default false;
update public.food_catalog set legacy_visible=true;
alter table food_admin.food_sources
 drop constraint food_sources_status_check,
 add constraint food_sources_status_check check(status in ('published','review','merged')),
 add column merged_into text references food_admin.food_sources(id),
 add constraint food_sources_merge_valid check((status='merged')=(merged_into is not null) and merged_into is distinct from id);
create index food_merged_into_idx on food_admin.food_sources(merged_into) where merged_into is not null;
create or replace function public.food_catalog_v1() returns jsonb language sql stable security invoker set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',id,'kind',kind,'name',name,'name_en',name_en,'kcal',kcal,'protein_g',protein_g,'fat_g',fat_g,
 'carb_g',carb_g,'fiber_g',fiber_g,'sugar_g',sugar_g,'sodium_mg',sodium_mg) order by id),'[]'::jsonb)
 from public.food_catalog where legacy_visible and kind in ('dish','ingredient')
$$;
revoke all on function public.food_catalog_v1() from public,anon;
grant execute on function public.food_catalog_v1() to authenticated;
create function public.food_catalog_v2() returns jsonb language sql stable security invoker set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',id,'kind',kind,'name',name,'name_en',name_en,'kcal',kcal,'protein_g',protein_g,'fat_g',fat_g,
 'carb_g',carb_g,'fiber_g',fiber_g,'sugar_g',sugar_g,'sodium_mg',sodium_mg) order by id),'[]'::jsonb)
 from public.food_catalog where kind in ('dish','ingredient')
$$;
revoke all on function public.food_catalog_v2() from public,anon;
grant execute on function public.food_catalog_v2() to authenticated;
