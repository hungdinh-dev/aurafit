-- =============================================================================
-- Calories never change by themselves (HLT-03 · HLT-02 · NUT-01 · NTF-04)
--
--   tdee_reviews             one row per Sunday evening: what weekly-review found (core `reviewTdee`)
--                            and, when it proposes another daily burn, what the user decided.
--   decide_tdee_review()     the user's "apply" or "keep as is".
--   notifications.kind       + 'tdee_proposed' (topic weekly) and 'intake_check' (topic meal: two days
--                            in a row logged under the safety floor).
--
-- The server only proposes. The app writes the new target (`nutrition_targets`, reason `manual`)
-- after the user accepts. export_my_data() picks the table up by its user_id column. Re-running is safe.
-- =============================================================================

create table if not exists public.tdee_reviews (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  review_date         date not null,
  status              text not null check (status in ('proposed', 'no_change', 'held', 'not_enough_data')),
  reasons             text[] not null default '{}',
  tdee_current_kcal   integer not null check (tdee_current_kcal between 500 and 10000),
  tdee_estimated_kcal integer check (tdee_estimated_kcal between 0 and 15000),
  margin_kcal         integer check (margin_kcal >= 0),
  tdee_proposed_kcal  integer check (tdee_proposed_kcal between 500 and 10000),
  -- { "windowStart", "windowEnd", "weighIns", "loggedDays", "avgIntakeKcal", "learningDays" }
  facts               jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  decision            text check (decision in ('accepted', 'declined')),
  decided_at          timestamptz,
  created_at          timestamptz not null default now(),
  constraint tdee_reviews_one_per_day unique (user_id, review_date),
  constraint tdee_reviews_proposal_check check ((status = 'proposed') = (tdee_proposed_kcal is not null)),
  constraint tdee_reviews_decided_check check (decision is null or (status = 'proposed' and decided_at is not null))
);

comment on table public.tdee_reviews is
  'Weekly review of the daily burn (HLT-03). Written by weekly-review; the user only accepts or declines (decide_tdee_review). Nothing here changes a target by itself.';
comment on column public.tdee_reviews.margin_kcal is 'How far the estimate may be off (one standard deviation, kcal).';
comment on column public.tdee_reviews.reasons is
  'core TdeeReviewReason: too_short, too_few_weigh_ins, too_few_logged_days, within_margin, eating_under_target, at_floor, step_limited, bounded; weekly-review adds declined_recently.';

alter table public.tdee_reviews enable row level security;

drop policy if exists tdee_reviews_owner_select on public.tdee_reviews;
create policy tdee_reviews_owner_select on public.tdee_reviews
  for select to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.tdee_reviews to service_role;
grant select on public.tdee_reviews to authenticated;
revoke insert, update, delete, truncate on public.tdee_reviews from authenticated;
revoke all on public.tdee_reviews from anon;

-- Returns true when the decision was stored; false when there is no open proposal with this id.
create or replace function public.decide_tdee_review(p_id uuid, p_decision text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'declined') then
    raise exception 'decide_tdee_review: decision must be accepted or declined' using errcode = '22023';
  end if;
  update public.tdee_reviews r set decision = p_decision, decided_at = now()
  where r.id = p_id and r.user_id = (select auth.uid()) and r.status = 'proposed' and r.decision is null;
  return found;
end;
$$;

revoke all on function public.decide_tdee_review(uuid, text) from public, anon;
grant execute on function public.decide_tdee_review(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- notifications: two new kinds, both written by the server only.
-- ---------------------------------------------------------------------------
create or replace function private.notification_topic(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'meal_reminder'    then 'meal'
    when 'intake_check'     then 'meal'
    when 'water_reminder'   then 'water'
    when 'weigh_reminder'   then 'weigh'
    when 'workout_reminder' then 'workout'
    when 'streak_milestone' then 'achievements'
    when 'streak_protected' then 'achievements'
    when 'level_up'         then 'achievements'
    when 'badge_earned'     then 'achievements'
    when 'aura_tier_up'     then 'achievements'
    when 'perfect_week'     then 'achievements'
    when 'boss_spawned'     then 'boss'
    when 'boss_defeated'    then 'boss'
    when 'target_adjusted'  then 'weekly'
    when 'tdee_proposed'    then 'weekly'
    when 'friend_request'   then 'friends'
    when 'friend_accepted'  then 'friends'
  end;
$$;

revoke all on function private.notification_topic(text) from public;
grant execute on function private.notification_topic(text) to authenticated, service_role;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in (
    'meal_reminder', 'intake_check', 'water_reminder', 'weigh_reminder', 'workout_reminder',
    'streak_milestone', 'streak_protected', 'level_up', 'badge_earned', 'aura_tier_up',
    'perfect_week', 'boss_spawned', 'boss_defeated', 'target_adjusted', 'tdee_proposed',
    'friend_request', 'friend_accepted'));
