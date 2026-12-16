create schema food_admin;
revoke all on schema food_admin from public,anon,authenticated;
create table food_admin.food_import_staging (
 id text primary key, payload jsonb not null check (jsonb_typeof(payload)='object')
);
create table public.food_catalog (
 id text primary key references food_admin.food_import_staging(id),
 name text not null, name_en text, name_key text not null, category text, region text,
 kind text not null check(kind in ('dish','ingredient','builtin')),
 basis text not null check(basis in ('per_serving','per_100g')),
 qty numeric not null check(qty>0), unit text not null, grams numeric check(grams>0),
 kcal numeric not null,protein_g numeric not null,carb_g numeric not null,fat_g numeric not null,
 fiber_g numeric,sugar_g numeric,sodium_mg numeric,
 check(least(kcal,protein_g,carb_g,fat_g,fiber_g,sugar_g,sodium_mg)>=0),
 check(kind='builtin' or (kind='dish' and basis='per_serving' and grams is null and qty=1 and unit='serving')
 or (kind='ingredient' and basis='per_100g' and grams is not null and grams=100 and unit='g' and qty=100))
);
create unique index food_unique_vdd on public.food_catalog(basis,name_key) where kind<>'builtin';
alter table public.food_catalog enable row level security;
revoke all on public.food_catalog from public,anon,authenticated;
grant select on public.food_catalog to authenticated;
create policy food_read on public.food_catalog for select to authenticated using(true);
create table food_admin.food_sources (
 id text primary key references food_admin.food_import_staging(id), origin text not null,
 code text not null, source_id text not null, status text not null check(status in ('published','review')),
 issues jsonb not null, builtin_ids jsonb not null, unique(origin,code),unique(origin,source_id)
);
create table food_admin.food_aliases (
 food_id text references public.food_catalog(id),alias text,primary key(food_id,alias)
);
create table food_admin.nutrient_definitions (
 key text,unit text,label text,primary key(key,unit,label)
);
create table food_admin.food_nutrients (
 food_id text references food_admin.food_sources(id),position int,key text not null,unit text not null,label text not null,
 amount numeric,primary key(food_id,position),foreign key(key,unit,label) references food_admin.nutrient_definitions
);
create view food_admin.food_servings with(security_invoker=true) as
 select id as food_id,basis,qty,unit,grams from public.food_catalog;
revoke all on all tables in schema food_admin from public,anon,authenticated;
