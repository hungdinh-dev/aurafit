-- =============================================================================
-- What is logged late still counts (OPS-01 · COA-01 · COA-02 · PRG-02)
--
--   daily_scores.result     + 'incomplete': no food was logged, so the day has no score.
--   daily_scores.*_pts      a pillar that was not logged gives its points to the others, so one
--                           pillar can hold up to 100 of them.
--   shield_ledger.reason    + 'refund': the day a shield was spent on passes after all.
--   apply_recompute_days()  writes the days close-day scored again (core `recomputeDays`).
--   *_summaries views       a day that was not logged is left out of the averages, not counted as 0.
--   intake_series()         kcal and macros straight from the meals, for every chart and statistic.
--
-- Additive: older clients and the running functions keep working. Re-running is safe.
-- =============================================================================

alter table public.daily_scores drop constraint if exists daily_scores_result_check;
alter table public.daily_scores add constraint daily_scores_result_check
  check (result in ('excellent', 'pass', 'fail', 'incomplete'));

alter table public.daily_scores drop constraint if exists daily_scores_nutrition_pts_check;
alter table public.daily_scores add constraint daily_scores_nutrition_pts_check check (nutrition_pts between 0 and 100);
alter table public.daily_scores drop constraint if exists daily_scores_sleep_pts_check;
alter table public.daily_scores add constraint daily_scores_sleep_pts_check check (sleep_pts between 0 and 100);
alter table public.daily_scores drop constraint if exists daily_scores_training_pts_check;
alter table public.daily_scores add constraint daily_scores_training_pts_check check (training_pts between 0 and 100);
alter table public.daily_scores drop constraint if exists daily_scores_water_pts_check;
alter table public.daily_scores add constraint daily_scores_water_pts_check check (water_pts between 0 and 100);
alter table public.daily_scores drop constraint if exists daily_scores_tasks_pts_check;
alter table public.daily_scores add constraint daily_scores_tasks_pts_check check (tasks_pts between 0 and 100);
alter table public.daily_scores drop constraint if exists daily_scores_weight_pts_check;
alter table public.daily_scores add constraint daily_scores_weight_pts_check check (weight_pts between 0 and 100);

comment on column public.daily_scores.result is
  'excellent | pass | fail, or incomplete: no food was logged. An incomplete day is neither passed nor failed; the streak waits while it can still be logged (7 days, core BACKFILL_DAYS).';
comment on column public.daily_scores.breakdown is
  'record (core DayRecord incl. `missing` pillars, used to rebuild the 37-day history), detail, tasks_redistributed, free_day, rest_day, events (CoachEvent[]), quests, engine. Since 2026-12-30 also streak_outcome, streak_after, coverage_pct (points that could be judged), excellent_rewarded, recomputed_at. xp_gained is the XP given for the day so far and never goes down.';

alter table public.shield_ledger drop constraint if exists shield_ledger_reason_check;
alter table public.shield_ledger add constraint shield_ledger_reason_check
  check (reason in ('excellent_day', 'monthly_gift', 'starter', 'protect_streak', 'free_day', 'boss_reward', 'refund'));

-- ---------------------------------------------------------------------------
-- apply_recompute_days: one transaction, only for days that are already closed.
-- `base` is the coach_state the numbers were computed from. When it has changed
-- since (another run closed or recomputed a day), nothing is written and the
-- function returns false; the next hourly run starts again from the new state.
-- Payload: supabase/functions/close-day/types.ts (RecomputePayload).
-- ---------------------------------------------------------------------------
create or replace function public.apply_recompute_days(p jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid  := (p ->> 'user_id')::uuid;
  v_base  jsonb := p -> 'base';
  v_state jsonb := p -> 'state';
  v_now   public.coach_state%rowtype;
  v_day   jsonb;
  v_date  date;
  v_sum   jsonb;
  v_score jsonb;
begin
  if v_user is null or v_base is null or v_state is null then
    raise exception 'apply_recompute_days: user_id, base and state are required';
  end if;

  -- Same lock as apply_close_day.
  perform pg_advisory_xact_lock(hashtext('close_day:' || v_user::text));

  select * into v_now from public.coach_state c where c.user_id = v_user for update;
  if not found
     or v_now.last_closed_date is distinct from (v_base ->> 'last_closed_date')::date
     or v_now.xp <> (v_base ->> 'xp')::bigint
     or v_now.streak <> (v_base ->> 'streak')::integer
     or v_now.shields <> (v_base ->> 'shields')::smallint
     or v_now.shield_fragments <> (v_base ->> 'shield_fragments')::smallint
  then
    return false;
  end if;

  for v_day in select e.value from jsonb_array_elements(coalesce(p -> 'days', '[]'::jsonb)) as e(value) loop
    v_date  := (v_day ->> 'local_date')::date;
    v_sum   := v_day -> 'summary';
    v_score := v_day -> 'score';

    if not exists (select 1 from public.daily_scores s where s.user_id = v_user and s.local_date = v_date) then
      raise exception 'apply_recompute_days: % is not closed', v_date;
    end if;

    if v_sum is not null and jsonb_typeof(v_sum) = 'object' then
      insert into public.daily_summaries as ds (
        user_id, local_date, kcal_in, protein_g, carb_g, fat_g, sugar_g, kcal_target, water_ml,
        sleep_min, sleep_quality, wake_time, steps, active_kcal, resting_hr, weight_kg,
        weight_trend_kg, is_free_day)
      values (
        v_user, v_date,
        coalesce((v_sum ->> 'kcal_in')::numeric, 0),
        coalesce((v_sum ->> 'protein_g')::numeric, 0),
        coalesce((v_sum ->> 'carb_g')::numeric, 0),
        coalesce((v_sum ->> 'fat_g')::numeric, 0),
        coalesce((v_sum ->> 'sugar_g')::numeric, 0),
        (v_sum ->> 'kcal_target')::integer,
        coalesce((v_sum ->> 'water_ml')::integer, 0),
        (v_sum ->> 'sleep_min')::integer,
        (v_sum ->> 'sleep_quality')::smallint,
        (v_sum ->> 'wake_time')::time,
        (v_sum ->> 'steps')::integer,
        (v_sum ->> 'active_kcal')::integer,
        (v_sum ->> 'resting_hr')::smallint,
        (v_sum ->> 'weight_kg')::numeric,
        (v_sum ->> 'weight_trend_kg')::numeric,
        coalesce((v_sum ->> 'is_free_day')::boolean, false))
      on conflict (user_id, local_date) do update set
        kcal_in = excluded.kcal_in, protein_g = excluded.protein_g, carb_g = excluded.carb_g,
        fat_g = excluded.fat_g, sugar_g = excluded.sugar_g, kcal_target = excluded.kcal_target,
        water_ml = excluded.water_ml, sleep_min = excluded.sleep_min,
        sleep_quality = excluded.sleep_quality, wake_time = excluded.wake_time,
        steps = excluded.steps, active_kcal = excluded.active_kcal,
        resting_hr = excluded.resting_hr, weight_kg = excluded.weight_kg,
        weight_trend_kg = excluded.weight_trend_kg, is_free_day = excluded.is_free_day;
    end if;

    if v_score is not null and jsonb_typeof(v_score) = 'object' then
      update public.daily_scores s set
        nutrition_pts = (v_score ->> 'nutrition_pts')::smallint,
        sleep_pts     = (v_score ->> 'sleep_pts')::smallint,
        training_pts  = (v_score ->> 'training_pts')::smallint,
        water_pts     = (v_score ->> 'water_pts')::smallint,
        tasks_pts     = (v_score ->> 'tasks_pts')::smallint,
        weight_pts    = (v_score ->> 'weight_pts')::smallint,
        penalty_pts   = coalesce((v_score ->> 'penalty_pts')::smallint, 0),
        total         = (v_score ->> 'total')::smallint,
        result        = v_score ->> 'result',
        shield_used   = coalesce((v_score ->> 'shield_used')::boolean, false),
        breakdown     = coalesce(v_score -> 'breakdown', s.breakdown)
      where s.user_id = v_user and s.local_date = v_date;
    end if;

    -- `stats` present = the full set of that day; a stat without data any more is removed.
    if jsonb_typeof(v_day -> 'stats') = 'array' then
      delete from public.stat_snapshots t
      where t.user_id = v_user and t.local_date = v_date
        and t.stat not in (select x ->> 'stat' from jsonb_array_elements(v_day -> 'stats') as x);
      insert into public.stat_snapshots (user_id, local_date, stat, value)
      select v_user, v_date, x ->> 'stat', (x ->> 'value')::numeric
      from jsonb_array_elements(v_day -> 'stats') as x
      on conflict (user_id, local_date, stat) do update set value = excluded.value;
    end if;

    -- A completed quest stays completed.
    update public.quests q set completed_at = now()
    where q.user_id = v_user and q.local_date = v_date and q.completed_at is null
      and q.code in (select jsonb_array_elements_text(coalesce(v_day -> 'quests_completed', '[]'::jsonb)));
  end loop;

  -- Bosses of the recomputed weeks: hits only go up, a win stays a win.
  update public.boss_battles b set
    hits   = greatest(b.hits, (x ->> 'hits')::smallint),
    won_at = coalesce(b.won_at, case when x ->> 'won_on' is not null then now() end),
    reward = coalesce(x -> 'reward', b.reward)
  from jsonb_array_elements(coalesce(p -> 'bosses', '[]'::jsonb)) as x
  where b.user_id = v_user and b.week_start = (x ->> 'week_start')::date;

  insert into public.shield_ledger (user_id, delta_shields, delta_fragments, reason, local_date)
  select v_user,
         coalesce((e ->> 'delta_shields')::smallint, 0),
         coalesce((e ->> 'delta_fragments')::smallint, 0),
         e ->> 'reason',
         (e ->> 'local_date')::date
  from jsonb_array_elements(coalesce(p -> 'ledger', '[]'::jsonb)) as e;

  insert into public.user_badges (user_id, badge_code)
  select v_user, b.code
  from jsonb_array_elements_text(coalesce(p -> 'badges', '[]'::jsonb)) as c(code)
  join public.badges b on b.code = c.code
  on conflict do nothing;

  update public.coach_state c set
    xp                    = greatest(c.xp, (v_state ->> 'xp')::bigint),   -- XP never decreases
    level                 = greatest(c.level, (v_state ->> 'level')::integer),
    streak                = (v_state ->> 'streak')::integer,
    best_streak           = greatest(c.best_streak, (v_state ->> 'best_streak')::integer),
    shields               = (v_state ->> 'shields')::smallint,
    shield_fragments      = (v_state ->> 'shield_fragments')::smallint,
    aura_score            = (v_state ->> 'aura_score')::numeric,
    aura_tier             = v_state ->> 'aura_tier',
    mood                  = v_state ->> 'mood',
    last_streak_lost_date = (v_state ->> 'last_streak_lost_date')::date,
    boss_wins             = greatest(c.boss_wins, coalesce((v_state ->> 'boss_wins')::integer, 0))
  where c.user_id = v_user;

  return true;
end;
$$;

revoke all on function public.apply_recompute_days(jsonb) from public, anon, authenticated;
grant execute on function public.apply_recompute_days(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Week / month / year views: "not logged" is not zero. Same columns and types.
-- ---------------------------------------------------------------------------
create or replace view public.weekly_summaries with (security_invoker = true) as
select
  user_id,
  date_trunc('week', local_date)::date        as period_start,
  count(*)::int                               as days,
  round(avg(kcal_in) filter (where kcal_in > 0), 1)   as avg_kcal_in,
  round(avg(protein_g) filter (where kcal_in > 0), 1) as avg_protein_g,
  round(avg(water_ml) filter (where water_ml > 0), 0) as avg_water_ml,
  round(avg(sleep_min), 0)                    as avg_sleep_min,
  round(avg(steps), 0)                        as avg_steps,
  round(avg(weight_kg), 1)                    as avg_weight_kg,
  (array_agg(weight_trend_kg order by local_date desc)
     filter (where weight_trend_kg is not null))[1] as last_weight_trend_kg,
  count(*) filter (where is_free_day)::int    as free_days
from public.daily_summaries
group by user_id, date_trunc('week', local_date);

create or replace view public.monthly_summaries with (security_invoker = true) as
select
  user_id,
  date_trunc('month', local_date)::date       as period_start,
  count(*)::int                               as days,
  round(avg(kcal_in) filter (where kcal_in > 0), 1)   as avg_kcal_in,
  round(avg(protein_g) filter (where kcal_in > 0), 1) as avg_protein_g,
  round(avg(water_ml) filter (where water_ml > 0), 0) as avg_water_ml,
  round(avg(sleep_min), 0)                    as avg_sleep_min,
  round(avg(steps), 0)                        as avg_steps,
  round(avg(weight_kg), 1)                    as avg_weight_kg,
  (array_agg(weight_trend_kg order by local_date desc)
     filter (where weight_trend_kg is not null))[1] as last_weight_trend_kg,
  count(*) filter (where is_free_day)::int    as free_days
from public.daily_summaries
group by user_id, date_trunc('month', local_date);

create or replace view public.yearly_summaries with (security_invoker = true) as
select
  user_id,
  date_trunc('year', local_date)::date        as period_start,
  count(*)::int                               as days,
  round(avg(kcal_in) filter (where kcal_in > 0), 1)   as avg_kcal_in,
  round(avg(protein_g) filter (where kcal_in > 0), 1) as avg_protein_g,
  round(avg(water_ml) filter (where water_ml > 0), 0) as avg_water_ml,
  round(avg(sleep_min), 0)                    as avg_sleep_min,
  round(avg(steps), 0)                        as avg_steps,
  round(avg(weight_kg), 1)                    as avg_weight_kg,
  (array_agg(weight_trend_kg order by local_date desc)
     filter (where weight_trend_kg is not null))[1] as last_weight_trend_kg,
  count(*) filter (where is_free_day)::int    as free_days
from public.daily_summaries
group by user_id, date_trunc('year', local_date);

-- ---------------------------------------------------------------------------
-- intake_series: the one source of "what did I eat" for charts and statistics.
-- Sums per period + the number of days with food (the average is sum / days).
-- Live: today and late entries are in it. RLS applies (security invoker).
-- ---------------------------------------------------------------------------
create or replace function public.intake_series(p_from date, p_to date, p_bucket text default 'day')
returns table (
  period_start date,
  days         integer,
  kcal         numeric,
  protein_g    numeric,
  carb_g       numeric,
  fat_g        numeric,
  sugar_g      numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_bucket is null or p_bucket not in ('day', 'week', 'month', 'year') then
    raise exception 'intake_series: bucket must be day, week, month or year' using errcode = '22023';
  end if;
  return query
  with d as (
    select e.local_date as day,
           sum(i.kcal)::numeric as kcal, sum(i.protein_g) as protein_g, sum(i.carb_g) as carb_g,
           sum(i.fat_g) as fat_g, sum(i.sugar_g) as sugar_g
    from public.meal_entries e
    join public.meal_items i on i.meal_entry_id = e.id
    where e.user_id = (select auth.uid()) and e.local_date between p_from and p_to
    group by e.local_date
  )
  select date_trunc(p_bucket, d.day::timestamp)::date, count(*)::integer,
         sum(d.kcal), sum(d.protein_g), sum(d.carb_g), sum(d.fat_g), sum(d.sugar_g)
  from d
  group by 1
  order by 1;
end;
$$;

revoke all on function public.intake_series(date, date, text) from public, anon;
grant execute on function public.intake_series(date, date, text) to authenticated, service_role;
