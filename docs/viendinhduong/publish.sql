begin;
select pg_advisory_xact_lock(hashtext('aurafit-food-publish'));
create temporary table incoming on commit drop as
 select id,payload as p,payload->'source_record' as raw from food_admin.food_import_staging;
do $$ begin
 if (select count(*) from incoming)<>2185 or
    (select count(*) from incoming where p->>'kind'='builtin')<>240 or
    (select count(*) from incoming where p->>'kind'='dish')<>1092 or
    (select count(*) from incoming where p->>'kind'='ingredient')<>853 or
    exists(select from incoming where p->>'source'='vdd' and (p#>>'{resolution,status}' is null or p#>>'{resolution,status}' is distinct from case when p->>'status'='candidate' then 'published' else p->>'status' end))
 then raise exception 'Unexpected food snapshot'; end if;
end $$;
insert into food_admin.food_sources(id,origin,code,source_id,status,issues,builtin_ids,merged_into)
select id,p->>'source',p->>'source_code',p->>'source_id',
 case when p->>'status'='candidate' then 'published' else p->>'status' end,p->'issues',p->'builtin_ids',p#>>'{resolution,merged_into}'
from incoming on conflict(id) do update set merged_into=excluded.merged_into,status=excluded.status,issues=excluded.issues,builtin_ids=excluded.builtin_ids;
insert into public.food_catalog
select id,(p->>'name')||suffix,nullif(p->>'name_en','')||suffix,(p->>'name_key')||suffix,p->>'category',p->>'region',p->>'kind',p->>'basis',
 (p->>'qty')::numeric,p->>'unit',(p->>'grams')::numeric,(p->>'kcal')::numeric,
 (p->>'protein_g')::numeric,(p->>'carb_g')::numeric,(p->>'fat_g')::numeric,
 (p->>'fiber_g')::numeric,(p->>'sugar_g')::numeric,(p->>'sodium_mg')::numeric,coalesce((p#>>'{resolution,legacy}')::boolean,true)
from incoming cross join lateral (select coalesce(p#>>'{resolution,suffix}','') suffix) tag where p->>'status'='candidate'
on conflict(id) do update set legacy_visible=excluded.legacy_visible,name=excluded.name,name_en=excluded.name_en,name_key=excluded.name_key,
category=excluded.category,region=excluded.region,basis=excluded.basis,qty=excluded.qty,unit=excluded.unit,
grams=excluded.grams,kcal=excluded.kcal,protein_g=excluded.protein_g,carb_g=excluded.carb_g,fat_g=excluded.fat_g,
fiber_g=excluded.fiber_g,sugar_g=excluded.sugar_g,sodium_mg=excluded.sodium_mg;
insert into food_admin.food_aliases
 select id,a from incoming cross join lateral jsonb_array_elements_text(coalesce(raw->'aliases','[]')||jsonb_build_array(p->>'name_en')) a
 where p->>'status'='candidate' and a<>'' on conflict do nothing;
create temp table measures on commit drop as
select id,ord::int as pos,n->>'key' as key,coalesce(n->>'unit',n->>'unit_name') as unit,n->>'name' as label,
 case when jsonb_typeof(coalesce(n->'value',n->'amount'))='number' then coalesce(n->>'value',n->>'amount')::numeric end amount
from incoming cross join lateral jsonb_array_elements(coalesce(raw->'nutrition',raw->'nutritional_components','[]')) with ordinality as details(n,ord)
union all
select id,1000+i::int,k,case when k='kcal' then 'kcal' when k='sodium_mg' then 'mg' else 'g' end,k,
 (coalesce(p->>k,raw->>k))::numeric from incoming cross join unnest(array['kcal','protein_g','carb_g','fat_g','fiber_g','sugar_g','sodium_mg','alcohol_g']) with ordinality t(k,i)
where (p->>'kind'='builtin' or k='kcal') and coalesce(p->>k,raw->>k) is not null;
insert into food_admin.nutrient_definitions select distinct key,unit,label from measures on conflict do nothing;
insert into food_admin.food_nutrients select * from measures
 on conflict(food_id,position) do update set key=excluded.key,unit=excluded.unit,label=excluded.label,amount=excluded.amount;
do $$ begin
 if (select count(*) from food_admin.food_sources where status='merged')<>2 or
 exists(select from food_admin.food_sources s left join public.food_catalog c on c.id=s.merged_into where s.status='merged' and c.id is null) or
 (select count(*) from public.food_catalog)<>2145 or
 exists(select from public.food_catalog c join food_admin.food_sources s using(id) where s.status<>'published')
 then raise exception 'Catalog mismatch'; end if;
end $$;
commit;