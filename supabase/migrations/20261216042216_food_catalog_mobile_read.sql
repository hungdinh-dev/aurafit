create function public.food_catalog_v1() returns jsonb language sql stable security invoker set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',id,'kind',kind,'name',name,'name_en',name_en,'kcal',kcal,'protein_g',protein_g,'fat_g',fat_g,
 'carb_g',carb_g,'fiber_g',fiber_g,'sugar_g',sugar_g,'sodium_mg',sodium_mg) order by id),'[]'::jsonb)
 from public.food_catalog where kind in ('dish','ingredient')
$$;
revoke all on function public.food_catalog_v1() from public,anon;
grant execute on function public.food_catalog_v1() to authenticated;
