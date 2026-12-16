-- 16 Viện Dinh dưỡng dishes list fiber ("xo") in mg or μg with values of 0.1–3.7. Fiber in
-- micrograms or milligrams at that size is impossible for a full dish (Bánh xèo 2.1, Su hào xào 1.4,
-- Cơm suất văn phòng 3.7): these are grams with the wrong unit. Use them as grams when below the
-- dish's carbohydrate (fiber is part of it), and fix the unit in the source table to match.
update public.food_catalog c
set fiber_g = n.amount
from food_admin.food_nutrients n
where n.food_id = c.id
  and c.kind = 'dish'
  and c.id like 'vdd:dish:%'
  and n.key = 'xo'
  and n.unit in ('mg', 'μg')
  and n.amount is not null
  and c.fiber_g is null
  and (c.carb_g is null or n.amount <= c.carb_g);

update food_admin.food_nutrients
set unit = 'g'
where key = 'xo'
  and unit in ('mg', 'μg')
  and amount is not null
  and food_id like 'vdd:dish:%';
