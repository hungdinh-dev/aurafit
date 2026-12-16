-- NUT-21 · Vi chất cho món đơn (trứng gà luộc, chuối, khoai lang luộc…).
--
-- Viện Dinh dưỡng đo đủ khoáng chất và vitamin cho thực phẩm (trên 100 g ăn được) nhưng chỉ vài
-- chỉ số cho món theo phần, và món tích hợp của AuraFit không có vi chất. Một món chỉ gồm MỘT
-- thực phẩm thì vi chất của nó là vi chất của thực phẩm gốc nhân số gam:
--   - món tích hợp: cặp chọn tay, số gam = khẩu phần của món; chỉ giữ khi năng lượng trên 100 g
--     lệch thực phẩm gốc không quá 25 %;
--   - món theo phần của Viện: tên trùng thực phẩm gốc ("Cam" ↔ "Cam, tươi", "Trứng gà ta luộc" ↔
--     "Trứng gà ta"), số gam = kcal món ÷ kcal gốc × 100, chỉ giữ khi số gam tính từ từng chất
--     chiếm từ 10 % năng lượng trở lên (đạm, carb, béo) cũng khớp trong 12 %.
-- Đồ uống tích hợp không lưu số gam (khẩu phần tính bằng ml): dùng số ml làm số gam.
-- Số của chính món (nếu có) luôn được ưu tiên; chỉ chất món chưa có mới lấy từ thực phẩm gốc.
-- Chỉ thêm bảng và hàm mới: không sửa food_catalog, food_nutrients, food_micros hay dữ liệu người dùng.

create table food_admin.food_micro_base (
  food_id text primary key references public.food_catalog (id) on delete cascade,
  base_id text not null references public.food_catalog (id) on delete cascade,
  grams numeric not null check (grams > 0 and grams <= 2000),
  method text not null check (method in ('builtin_serving', 'vdd_single_food')),
  note text
);

alter table food_admin.food_micro_base enable row level security;
revoke all on food_admin.food_micro_base from public, anon, authenticated;

comment on table food_admin.food_micro_base is
  'NUT-21: single-food items whose micronutrients come from one VDD ingredient (per 100 g) × grams.';

-- 1) Món tích hợp ↔ thực phẩm Viện cùng loại, cùng trạng thái.
with pairs (food_id, base_id, note, ml) as (
  values
    ('trung-luoc', 'vdd:ingredient:9001', 'trứng luộc: phần ăn được như trứng tươi', null),
    ('long-trang-trung', 'vdd:ingredient:9003', null, null),
    ('trung-vit-luoc', 'vdd:ingredient:9004', 'trứng luộc: phần ăn được như trứng tươi', null),
    ('trung-vit-lon', 'vdd:ingredient:9010', null, null),
    ('trung-cut', 'vdd:ingredient:9007', 'trứng luộc: phần ăn được như trứng tươi', null),
    ('khoai-lang', 'vdd:ingredient:2008002', null, null),
    ('khoai-tay', 'vdd:ingredient:2014002', null, null),
    ('su-su-luoc', 'vdd:ingredient:4098002', null, null),
    ('bong-cai-xanh', 'vdd:ingredient:4100002', null, null),
    ('ca-rot', 'vdd:ingredient:4007', null, null),
    ('ca-chua', 'vdd:ingredient:4005', null, null),
    ('dua-leo', 'vdd:ingredient:4027', null, null),
    ('gia-do', 'vdd:ingredient:4036', null, null),
    ('cam', 'vdd:ingredient:5002', null, null),
    ('xoai', 'vdd:ingredient:5055', null, null),
    ('du-du', 'vdd:ingredient:5017', null, null),
    ('dua-hau', 'vdd:ingredient:5011', null, null),
    ('thanh-long', 'vdd:ingredient:5044', null, null),
    ('oi', 'vdd:ingredient:5040', null, null),
    ('buoi', 'vdd:ingredient:5001', null, null),
    ('nho', 'vdd:ingredient:5037', null, null),
    ('tao', 'vdd:ingredient:5051', null, null),
    ('sau-rieng', 'vdd:ingredient:5048', null, null),
    ('chom-chom', 'vdd:ingredient:5004', null, null),
    ('nhan', 'vdd:ingredient:5035', null, null),
    ('vai', 'vdd:ingredient:5052', null, null),
    ('mang-cut', 'vdd:ingredient:5061', null, null),
    ('le', 'vdd:ingredient:5023', null, null),
    ('dau-tay', 'vdd:ingredient:5009', null, null),
    ('kiwi', 'vdd:ingredient:5056', null, null),
    ('chuoi', 'vdd:ingredient:5007', null, null),
    ('tom-luoc', 'vdd:ingredient:8051002', null, null),
    ('dau-phu', 'vdd:ingredient:3025', null, null),
    ('nem-chua', 'vdd:ingredient:7073', null, null),
    ('sua-chua-khong-duong', 'vdd:ingredient:10036', null, null),
    ('sua-chua-uong', 'vdd:ingredient:10031', 'đồ uống: ml dùng như g', 65),
    ('sua-tuoi-khong-duong', 'vdd:ingredient:10001', 'đồ uống: ml dùng như g', 180),
    ('sua-dac', 'vdd:ingredient:10047', null, null),
    ('hat-dieu', 'vdd:ingredient:3015', null, null),
    ('hanh-nhan', 'vdd:ingredient:3042011', null, null),
    ('hat-huong-duong', 'vdd:ingredient:3041011', null, null),
    ('dau-phong', 'vdd:ingredient:3017', 'lạc rang: theo lạc hạt khô', null),
    ('nuoc-mam', 'vdd:ingredient:13015', 'đồ uống: ml dùng như g', 15),
    ('mayonnaise', 'vdd:ingredient:13023', null, null),
    ('duong', 'vdd:ingredient:12013', null, null),
    ('mat-ong', 'vdd:ingredient:12026', null, null),
    ('nuoc-dua', 'vdd:ingredient:14006', 'đồ uống: ml dùng như g', 300),
    ('chocopie', 'vdd:ingredient:12044', null, null),
    ('banh-chung', 'vdd:ingredient:15006', null, null),
    ('mo-heo', 'vdd:ingredient:6004', null, null),
    ('bo-lat', 'vdd:ingredient:6001', null, null),
    ('dau-an', 'vdd:ingredient:6010', 'dầu ăn: theo dầu đậu tương', null)
)
insert into food_admin.food_micro_base (food_id, base_id, grams, method, note)
select p.food_id, p.base_id, coalesce(f.grams, p.ml), 'builtin_serving', p.note
from pairs p
join public.food_catalog f on f.id = p.food_id and f.kind = 'builtin' and f.kcal > 0
join public.food_catalog b on b.id = p.base_id and b.kind = 'ingredient' and b.kcal > 0
where coalesce(f.grams, p.ml) > 0
  and abs(f.kcal / coalesce(f.grams, p.ml) * 100 - b.kcal) <= 0.25 * b.kcal;

-- 2) Món theo phần của Viện chỉ gồm một thực phẩm.
with d as (
  select id, lower(regexp_replace(name, ' · .*$', '')) as base, kcal, protein_g, carb_g, fat_g
  from public.food_catalog
  where kind = 'dish' and kcal > 0
),
i as (
  select c.id, lower(regexp_replace(c.name, ' · .*$', '')) as base, c.kcal, c.protein_g, c.carb_g, c.fat_g
  from public.food_catalog c
  where c.kind = 'ingredient' and c.kcal > 0
    and (select count(*) from food_admin.food_micros m where m.food_id = c.id and m.excluded is null) >= 10
),
pairs as (
  select d.id as food_id, i.id as base_id, d.kcal / i.kcal * 100 as grams,
    case
      when i.base = d.base then 1
      when i.base = d.base || ', tươi' then 2
      when d.base like '% luộc' and i.base = regexp_replace(d.base, ' luộc$', '') || ', luộc' then 1
      else 3
    end as priority,
    array_remove(array[
      case when i.protein_g * 4 >= 0.1 * i.kcal and d.protein_g is not null then d.protein_g / i.protein_g * 100 end,
      case when i.carb_g * 4 >= 0.1 * i.kcal and d.carb_g is not null then d.carb_g / i.carb_g * 100 end,
      case when i.fat_g * 9 >= 0.1 * i.kcal and d.fat_g is not null then d.fat_g / i.fat_g * 100 end
    ], null) as checks
  from d
  join i on i.base = d.base
    or i.base = d.base || ', tươi'
    or (d.base like '% luộc' and i.base in (regexp_replace(d.base, ' luộc$', '') || ', luộc', regexp_replace(d.base, ' luộc$', '')))
)
insert into food_admin.food_micro_base (food_id, base_id, grams, method, note)
select distinct on (food_id) food_id, base_id, round(grams, 1), 'vdd_single_food', null
from pairs p
where cardinality(checks) > 0
  and grams between 1 and 2000
  and not exists (select 1 from unnest(checks) g where abs(g - p.grams) > 0.12 * p.grams)
order by food_id, priority, base_id;

-- Vi chất của một món: số của chính món, rồi chất còn thiếu theo thực phẩm gốc × số gam.
-- Dữ liệu công khai của Viện Dinh dưỡng, nên ai cũng gọi được (cả khi chưa đăng nhập).
create function public.food_micros_v2 (p_food_id text)
returns table (key text, amount numeric, unit text, base_id text, base_name text, base_grams numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with own as (
    select m.key, m.amount, m.unit
    from food_admin.food_micros m
    where m.food_id = p_food_id and m.excluded is null
  ),
  base as (
    select b.base_id, b.grams, regexp_replace(c.name, ' · .*$', '') as name
    from food_admin.food_micro_base b
    join public.food_catalog c on c.id = b.base_id
    where b.food_id = p_food_id
  )
  select o.key, o.amount, o.unit, null::text, null::text, null::numeric
  from own o
  union all
  select m.key, round(m.amount * b.grams / 100, 4), m.unit, b.base_id, b.name, b.grams
  from base b
  join food_admin.food_micros m on m.food_id = b.base_id and m.excluded is null
  where not exists (select 1 from own o where o.key = m.key);
$$;

revoke all on function public.food_micros_v2 (text) from public;
grant execute on function public.food_micros_v2 (text) to anon, authenticated;
