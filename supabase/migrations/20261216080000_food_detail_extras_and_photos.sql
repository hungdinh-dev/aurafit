-- Food detail (canvas screen 90, NUT-19 · NUT-20).
-- 1. Saturated fat, cholesterol and water per catalog row, taken from the Viện Dinh dưỡng source
--    rows already in food_admin.food_nutrients. Values that cannot be right are left out (null):
--    saturated fat above total fat, and seven dishes whose cholesterol is far above anything their
--    ingredients can hold (hotpots at 25 000–35 000 mg, a pepper stir-fry at 168 mg, …).
-- 2. food_catalog_v3(): v2 plus the three columns (v2 stays for clients not yet updated).
-- 3. food_photos: the user's own picture for a food, private to them (bucket meal-photos).

alter table public.food_catalog
  add column if not exists sat_fat_g numeric check (sat_fat_g >= 0),
  add column if not exists cholesterol_mg numeric check (cholesterol_mg >= 0),
  add column if not exists water_g numeric check (water_g >= 0 and water_g <= 100);

with n as (
  select food_id,
    max(amount) filter (where key = 'fatty-acids-total-saturated' and unit = 'g') as sat,
    max(amount) filter (where key = 'cholesterol' and unit = 'mg') as chol,
    max(amount) filter (where key = 'water' and unit = 'g') as water
  from food_admin.food_nutrients
  group by food_id
)
update public.food_catalog c set
  sat_fat_g = case when n.sat is not null and (c.fat_g is null or n.sat <= c.fat_g * 1.02 + 0.1) then n.sat end,
  cholesterol_mg = case
    when c.id in ('vdd:dish:VPF-000281', 'vdd:dish:VPF-000282', 'vdd:dish:VPF-000283', 'vdd:dish:VPF-000194',
                  'vdd:dish:VPF-000268', 'vdd:dish:VPF-000044', 'vdd:dish:VPF-000171') then null
    else n.chol end,
  water_g = case
    when c.kind = 'ingredient' and n.water is not null
      and n.water + coalesce(c.protein_g, 0) + coalesce(c.carb_g, 0) + coalesce(c.fat_g, 0) <= 105 then n.water end
from n
where n.food_id = c.id and c.kind in ('dish', 'ingredient');

create or replace function public.food_catalog_v3() returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'kind', kind, 'name', name, 'name_en', name_en, 'kcal', kcal, 'protein_g', protein_g, 'fat_g', fat_g,
    'carb_g', carb_g, 'fiber_g', fiber_g, 'sugar_g', sugar_g, 'sodium_mg', sodium_mg,
    'sat_fat_g', sat_fat_g, 'cholesterol_mg', cholesterol_mg, 'water_g', water_g) order by id), '[]'::jsonb)
  from public.food_catalog where kind in ('dish', 'ingredient')
$$;
revoke all on function public.food_catalog_v3() from public, anon;
grant execute on function public.food_catalog_v3() to authenticated;

create table if not exists public.food_photos (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Built-in / catalog id ("trung-vit-luoc", "vdd:dish:HAN-123002") or "mine:<saved food id>".
  food_key text not null check (char_length(food_key) between 1 and 200),
  photo_path text not null check (char_length(photo_path) <= 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, food_key),
  -- The file must sit in the user's own folder of meal-photos.
  check (split_part(photo_path, '/', 1) = user_id::text)
);
alter table public.food_photos enable row level security;
create policy food_photos_owner_select on public.food_photos for select to authenticated using (user_id = (select auth.uid()));
create policy food_photos_owner_insert on public.food_photos for insert to authenticated with check (user_id = (select auth.uid()));
create policy food_photos_owner_update on public.food_photos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy food_photos_owner_delete on public.food_photos for delete to authenticated using (user_id = (select auth.uid()));
