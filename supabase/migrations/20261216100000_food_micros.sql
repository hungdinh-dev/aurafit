-- NUT-21 · Vi chất: vitamins, minerals, fatty acids and amino acids of the Viện Dinh dưỡng foods,
-- read on demand by food detail (screen 90).
--
-- Additive only. The source table food_admin.food_nutrients is NOT changed; food_catalog is NOT
-- changed; meals keep their own numbers. A new table holds one cleaned row per food and nutrient,
-- built from the source by food_admin.rebuild_food_micros(), which can be run again after new
-- foods are imported.
--
-- Cleaning, all visible in food_admin.nutrient_map and in food_micros.note / excluded:
--   * one key per nutrient: canxi / calcium / ca → calcium_mg, sat / iron / fe → iron_mg, kem / zinc
--     / zn → zinc_mg, magie / magnesium / mg → magnesium_mg, kali / potassium / k → potassium_mg
--     (no food has two of them);
--   * wrong units fixed where the size of the numbers leaves no doubt: dish vitamin C "g" (median
--     20.9) and "μg" are mg; dish beta-caroten "mg" (median 205, same as the μg rows) and "g" are
--     μg; dish potassium "μg" (median 815) is mg; dish trans fat in mg becomes g;
--   * dropped (kept with a reason, never returned): dish MUFA+PUFA in "mg" (unit unclear), values
--     above a hard ceiling (iron 60 mg per dish serving / 100 mg per 100 g, zinc 80 mg, vitamin B2 20 mg, vitamin E 60 mg, vitamin C
--     2,000 mg, vitamin A 50,000 μg per dish serving / 20,000 μg per 100 g), and fatty acids larger
--     than the food's total fat.
-- Dish values are per VDD serving, ingredient values per 100 g, like food_catalog.

create table if not exists food_admin.nutrient_map (
  source_key text not null,
  source_unit text not null,
  kind text not null check (kind in ('dish', 'ingredient')),
  key text not null,
  unit text not null,
  factor numeric not null default 1,
  -- Lower wins when a food has several source keys for one nutrient (folate total before food).
  priority smallint not null default 1,
  note text,
  primary key (source_key, source_unit, kind)
);

truncate food_admin.nutrient_map;
insert into food_admin.nutrient_map (source_key, source_unit, kind, key, unit, factor, priority, note) values
  -- minerals, dishes
  ('canxi', 'mg', 'dish', 'calcium_mg', 'mg', 1, 1, null),
  ('calcium', 'mg', 'dish', 'calcium_mg', 'mg', 1, 1, null),
  ('sat', 'mg', 'dish', 'iron_mg', 'mg', 1, 1, 'sắt'),
  ('iron', 'mg', 'dish', 'iron_mg', 'mg', 1, 1, null),
  ('kem', 'mg', 'dish', 'zinc_mg', 'mg', 1, 1, 'kẽm'),
  ('zinc', 'mg', 'dish', 'zinc_mg', 'mg', 1, 1, null),
  ('magie', 'mg', 'dish', 'magnesium_mg', 'mg', 1, 1, null),
  ('magnesium', 'mg', 'dish', 'magnesium_mg', 'mg', 1, 1, null),
  ('kali', 'mg', 'dish', 'potassium_mg', 'mg', 1, 1, null),
  ('potassium', 'mg', 'dish', 'potassium_mg', 'mg', 1, 1, null),
  ('potassium', 'μg', 'dish', 'potassium_mg', 'mg', 1, 1, 'unit_fixed: μg → mg'),
  -- vitamins, dishes
  ('vitamin-a', 'μg', 'dish', 'vit_a_ug', 'μg', 1, 2, null),
  ('beta-caroten', 'μg', 'dish', 'beta_carotene_ug', 'μg', 1, 1, null),
  ('beta-carote', 'μg', 'dish', 'beta_carotene_ug', 'μg', 1, 1, null),
  ('beta-caroten', 'mg', 'dish', 'beta_carotene_ug', 'μg', 1, 1, 'unit_fixed: mg → μg'),
  ('beta-caroten', 'g', 'dish', 'beta_carotene_ug', 'μg', 1, 1, 'unit_fixed: g → μg'),
  ('vitamin-c', 'mg', 'dish', 'vit_c_mg', 'mg', 1, 1, null),
  ('vitamin-c', 'g', 'dish', 'vit_c_mg', 'mg', 1, 1, 'unit_fixed: g → mg'),
  ('vitamin-c', 'μg', 'dish', 'vit_c_mg', 'mg', 1, 1, 'unit_fixed: μg → mg'),
  -- fats, dishes
  ('mufa-pufa', 'g', 'dish', 'mufa_pufa_g', 'g', 1, 1, null),
  ('mufa-pufa', 'mg', 'dish', 'mufa_pufa_g', 'g', 1, 1, 'drop: unit unclear'),
  ('transfat', 'mg', 'dish', 'trans_g', 'g', 0.001, 1, null),
  -- minerals, ingredients
  ('ca', 'mg', 'ingredient', 'calcium_mg', 'mg', 1, 1, null),
  ('p', 'mg', 'ingredient', 'phosphorus_mg', 'mg', 1, 1, null),
  ('fe', 'mg', 'ingredient', 'iron_mg', 'mg', 1, 1, null),
  ('zn', 'mg', 'ingredient', 'zinc_mg', 'mg', 1, 1, null),
  ('mg', 'mg', 'ingredient', 'magnesium_mg', 'mg', 1, 1, null),
  ('k', 'mg', 'ingredient', 'potassium_mg', 'mg', 1, 1, null),
  ('cu', 'mg', 'ingredient', 'copper_mg', 'mg', 1, 1, null),
  ('mn', 'mg', 'ingredient', 'manganese_mg', 'mg', 1, 1, null),
  ('se', 'mcg', 'ingredient', 'selenium_ug', 'μg', 1, 1, null),
  -- vitamins, ingredients
  ('vit-a-rae', 'mcg', 'ingredient', 'vit_a_ug', 'μg', 1, 1, null),
  ('vit-a-re', 'mcg', 'ingredient', 'vit_a_ug', 'μg', 1, 3, null),
  ('retinol', 'mcg', 'ingredient', 'retinol_ug', 'μg', 1, 1, null),
  ('carotene', 'mcg', 'ingredient', 'beta_carotene_ug', 'μg', 1, 1, null),
  ('carotene-alpha', 'mcg', 'ingredient', 'alpha_carotene_ug', 'μg', 1, 1, null),
  ('cryptoxanthin-beta', 'mcg', 'ingredient', 'beta_cryptoxanthin_ug', 'μg', 1, 1, null),
  ('lycopene', 'mcg', 'ingredient', 'lycopene_ug', 'μg', 1, 1, null),
  ('lutein-zeaxanthin', 'mcg', 'ingredient', 'lutein_zeaxanthin_ug', 'μg', 1, 1, null),
  ('thiamin', 'mg', 'ingredient', 'vit_b1_mg', 'mg', 1, 1, null),
  ('riboflavin', 'mg', 'ingredient', 'vit_b2_mg', 'mg', 1, 1, null),
  ('niacin', 'mg', 'ingredient', 'vit_b3_mg', 'mg', 1, 1, null),
  ('pantothenic-acid', 'mg', 'ingredient', 'vit_b5_mg', 'mg', 1, 1, null),
  ('vit-b6', 'mg', 'ingredient', 'vit_b6_mg', 'mg', 1, 1, null),
  ('folate-total', 'mcg', 'ingredient', 'folate_ug', 'μg', 1, 1, null),
  ('folate-food', 'mcg', 'ingredient', 'folate_ug', 'μg', 1, 2, null),
  ('folate-dfe', 'mcg', 'ingredient', 'folate_ug', 'μg', 1, 3, null),
  ('vit-b12', 'mcg', 'ingredient', 'vit_b12_ug', 'μg', 1, 1, null),
  ('vit-c', 'mg', 'ingredient', 'vit_c_mg', 'mg', 1, 1, null),
  ('vit-d-d2-d3', 'mcg', 'ingredient', 'vit_d_ug', 'μg', 1, 1, null),
  ('vit-d3-cholecalciferol', 'mcg', 'ingredient', 'vit_d_ug', 'μg', 1, 2, null),
  ('vit-d2-ergocalciferol', 'mcg', 'ingredient', 'vit_d_ug', 'μg', 1, 3, null),
  ('vit-e', 'mg', 'ingredient', 'vit_e_mg', 'mg', 1, 1, null),
  ('tocopherol-alpha', 'mg', 'ingredient', 'vit_e_mg', 'mg', 1, 2, null),
  ('vit-k-phylloquinone', 'mcg', 'ingredient', 'vit_k_ug', 'μg', 1, 1, null),
  ('choline-total', 'mg', 'ingredient', 'choline_mg', 'mg', 1, 1, null),
  -- fats, ingredients
  ('fatty-acids-total-monounsaturated', 'g', 'ingredient', 'mufa_g', 'g', 1, 1, null),
  ('fatty-acids-total-polyunsaturated', 'g', 'ingredient', 'pufa_g', 'g', 1, 1, null),
  ('fatty-acids-total-trans', 'g', 'ingredient', 'trans_g', 'g', 1, 1, null),
  ('c-18-2-cis-n-6-linoleic-acid', 'g', 'ingredient', 'la_g', 'g', 1, 1, null),
  ('c-18-3-cis-n-3-alpha-linolenic-acid', 'g', 'ingredient', 'ala_g', 'g', 1, 1, null),
  ('c20-5-n-3-epa', 'g', 'ingredient', 'epa_g', 'g', 1, 1, null),
  ('c22-6-n-3-dha', 'g', 'ingredient', 'dha_g', 'g', 1, 1, null),
  -- amino acids, ingredients
  ('lysine', 'mg', 'ingredient', 'lysine_mg', 'mg', 1, 1, null),
  ('methionine', 'mg', 'ingredient', 'methionine_mg', 'mg', 1, 1, null),
  ('cystine', 'mg', 'ingredient', 'cystine_mg', 'mg', 1, 1, null),
  ('phenylalanine', 'mg', 'ingredient', 'phenylalanine_mg', 'mg', 1, 1, null),
  ('tyrosine', 'mg', 'ingredient', 'tyrosine_mg', 'mg', 1, 1, null),
  ('threonine', 'mg', 'ingredient', 'threonine_mg', 'mg', 1, 1, null),
  ('tryptophan', 'mg', 'ingredient', 'tryptophan_mg', 'mg', 1, 1, null),
  ('valine', 'mg', 'ingredient', 'valine_mg', 'mg', 1, 1, null),
  ('leucine', 'mg', 'ingredient', 'leucine_mg', 'mg', 1, 1, null),
  ('isoleucine', 'mg', 'ingredient', 'isoleucine_mg', 'mg', 1, 1, null),
  ('histidine', 'mg', 'ingredient', 'histidine_mg', 'mg', 1, 1, null),
  ('arginine', 'mg', 'ingredient', 'arginine_mg', 'mg', 1, 1, null),
  ('alanine', 'mg', 'ingredient', 'alanine_mg', 'mg', 1, 1, null),
  ('aspartic-acid', 'mg', 'ingredient', 'aspartic_acid_mg', 'mg', 1, 1, null),
  ('glutamic-acid', 'mg', 'ingredient', 'glutamic_acid_mg', 'mg', 1, 1, null),
  ('glycine', 'mg', 'ingredient', 'glycine_mg', 'mg', 1, 1, null),
  ('proline', 'mg', 'ingredient', 'proline_mg', 'mg', 1, 1, null),
  ('serine', 'mg', 'ingredient', 'serine_mg', 'mg', 1, 1, null);

create table if not exists food_admin.food_micros (
  food_id text not null references public.food_catalog (id) on delete cascade,
  key text not null,
  amount numeric not null check (amount >= 0),
  unit text not null,
  source_key text not null,
  source_unit text not null,
  note text,
  -- Why the value is not shown (null = shown). The row stays for review.
  excluded text,
  primary key (food_id, key)
);

create or replace function food_admin.rebuild_food_micros()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from food_admin.food_micros;

  insert into food_admin.food_micros (food_id, key, amount, unit, source_key, source_unit, note, excluded)
  select distinct on (s.food_id, m.key)
    s.food_id, m.key, round(s.amount * m.factor, 4), m.unit, s.key, s.unit, m.note, null
  from food_admin.food_nutrients s
  join public.food_catalog c on c.id = s.food_id
  join food_admin.nutrient_map m on m.source_key = s.key and m.source_unit = s.unit and m.kind = c.kind
  where c.id like 'vdd:%' and s.amount is not null and s.amount >= 0
  order by s.food_id, m.key, m.priority, s.position;

  update food_admin.food_micros set excluded = 'unit unclear' where note like 'drop:%';

  update food_admin.food_micros mi set excluded = 'above ceiling'
  from public.food_catalog c
  where c.id = mi.food_id and mi.excluded is null and (
       (mi.key = 'iron_mg' and mi.amount > case when c.kind = 'dish' then 60 else 100 end)
    or (mi.key = 'zinc_mg' and mi.amount > 80)
    or (mi.key = 'vit_b2_mg' and mi.amount > 20)
    or (mi.key = 'vit_e_mg' and mi.amount > 60)
    or (mi.key = 'vit_c_mg' and mi.amount > 2000)
    or (mi.key = 'vit_a_ug' and mi.amount > case when c.kind = 'dish' then 50000 else 20000 end));

  update food_admin.food_micros mi set excluded = 'more than total fat'
  from public.food_catalog c
  where c.id = mi.food_id and mi.excluded is null and c.fat_g is not null
    and mi.key in ('mufa_g', 'pufa_g', 'mufa_pufa_g', 'trans_g', 'la_g', 'ala_g', 'epa_g', 'dha_g')
    and mi.amount > c.fat_g * 1.02 + 0.1;

  select count(*) into n from food_admin.food_micros where excluded is null;
  return n;
end;
$$;

revoke all on function food_admin.rebuild_food_micros() from public;

select food_admin.rebuild_food_micros();

-- What screen 90 reads: the shown micronutrients of one food. food_admin is not exposed, so this
-- runs as its owner and returns only the cleaned rows of the asked food.
create or replace function public.food_micros(p_food_id text)
returns table (key text, amount numeric, unit text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.key, m.amount, m.unit
  from food_admin.food_micros m
  where m.food_id = p_food_id and m.excluded is null
  order by m.key;
$$;

revoke all on function public.food_micros(text) from public, anon;
grant execute on function public.food_micros(text) to authenticated;
