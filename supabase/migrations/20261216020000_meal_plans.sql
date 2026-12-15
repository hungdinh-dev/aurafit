-- =============================================================================
-- Meal plans (docs/FEATURES.md §10.4, PLN-01…05)
--
--   meal_plans                – one plan per account and week (Monday), with the setup answers
--                               (meals per day, diet style, foods to avoid, eating out, cooking
--                               time, budget, household size, batch cooking) in `settings`.
--   meal_plan_items           – the planned dishes: a day, a meal slot, a dish reference (a
--                               built-in food id or a recipe id, both static app data), servings,
--                               locked, and the diary meal / item it was logged as ("Đã ăn").
--   meal_plan_grocery_checks  – shopping list marks per plan: bought, already at home, and the
--                               user's own extra lines (label set, key 'custom:<uuid>').
--
-- Recipes and the food database ship with the app (packages/core), so there is no recipes table.
-- Owner-only: plans by user_id; items and checks through their plan's owner.
-- =============================================================================

create table if not exists public.meal_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  settings    jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, week_start)
);

comment on table public.meal_plans is 'Weekly meal plan per account (PLN-01/02). settings = setup answers (packages/core nutrition.MealPlanSettings). Owner-only.';

create table if not exists public.meal_plan_items (
  id             uuid primary key default gen_random_uuid(),
  plan_id        uuid not null references public.meal_plans (id) on delete cascade,
  local_date     date not null,
  slot           text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  position       smallint not null default 0 check (position between 0 and 50),
  dish_kind      text not null check (dish_kind in ('food', 'recipe')),
  dish_id        text not null check (char_length(dish_id) between 1 and 80),
  servings       numeric(4, 2) not null check (servings > 0 and servings <= 10),
  locked         boolean not null default false,
  -- "Đã ăn": the diary meal / item created for this dish. Deleting it in the diary un-marks the dish.
  eaten_meal_id  uuid references public.meal_entries (id) on delete set null,
  eaten_item_id  uuid references public.meal_items (id) on delete set null,
  created_at     timestamptz not null default now()
);

comment on table public.meal_plan_items is 'Dishes of a meal plan (PLN-02). dish_kind/dish_id point at static app data (built-in food or recipe). Owner via meal_plans.';

create index if not exists meal_plan_items_plan_date_idx on public.meal_plan_items (plan_id, local_date, slot, position);
create index if not exists meal_plan_items_eaten_meal_idx on public.meal_plan_items (eaten_meal_id) where eaten_meal_id is not null;
create index if not exists meal_plan_items_eaten_item_idx on public.meal_plan_items (eaten_item_id) where eaten_item_id is not null;

create table if not exists public.meal_plan_grocery_checks (
  plan_id     uuid not null references public.meal_plans (id) on delete cascade,
  item_key    text not null check (char_length(item_key) between 1 and 120),
  checked     boolean not null default false,
  at_home     boolean not null default false,
  -- Only for the user's own lines ('custom:<uuid>').
  label       text check (label is null or char_length(label) between 1 and 80),
  updated_at  timestamptz not null default now(),
  primary key (plan_id, item_key)
);

comment on table public.meal_plan_grocery_checks is 'Shopping list marks of a meal plan (PLN-05): bought / at home / own lines. Owner via meal_plans.';

-- updated_at on plan changes (settings edits, regenerate).
create or replace function public.meal_plans_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists meal_plans_touch on public.meal_plans;
create trigger meal_plans_touch before update on public.meal_plans
  for each row execute function public.meal_plans_touch();

drop trigger if exists meal_plan_grocery_checks_touch on public.meal_plan_grocery_checks;
create trigger meal_plan_grocery_checks_touch before update on public.meal_plan_grocery_checks
  for each row execute function public.meal_plans_touch();

-- RLS ------------------------------------------------------------------------------------------
alter table public.meal_plans enable row level security;
alter table public.meal_plan_items enable row level security;
alter table public.meal_plan_grocery_checks enable row level security;

drop policy if exists meal_plans_owner_all on public.meal_plans;
create policy meal_plans_owner_all on public.meal_plans
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Items: the plan must be the caller's, and a diary link may only point at the caller's own meal / item.
drop policy if exists meal_plan_items_owner_all on public.meal_plan_items;
create policy meal_plan_items_owner_all on public.meal_plan_items
  for all to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  with check (
    exists (select 1 from public.meal_plans p where p.id = plan_id and p.user_id = (select auth.uid()))
    and (eaten_meal_id is null
         or exists (select 1 from public.meal_entries m where m.id = eaten_meal_id and m.user_id = (select auth.uid())))
    and (eaten_item_id is null
         or exists (select 1 from public.meal_items i where i.id = eaten_item_id and i.user_id = (select auth.uid())))
  );

drop policy if exists meal_plan_grocery_checks_owner_all on public.meal_plan_grocery_checks;
create policy meal_plan_grocery_checks_owner_all on public.meal_plan_grocery_checks
  for all to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.meal_plans p where p.id = plan_id and p.user_id = (select auth.uid())));

-- Grants (explicit, as in 20261210041000_data_api_grants.sql) ---------------------------------
grant select, insert, update, delete on public.meal_plans, public.meal_plan_items, public.meal_plan_grocery_checks to authenticated;
grant all on public.meal_plans, public.meal_plan_items, public.meal_plan_grocery_checks to service_role;
revoke all on public.meal_plans, public.meal_plan_items, public.meal_plan_grocery_checks from anon;
