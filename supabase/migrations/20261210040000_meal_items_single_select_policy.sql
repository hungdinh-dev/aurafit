-- =============================================================================
-- meal_items: one permissive SELECT policy instead of two (perf advisor 0006
-- multiple_permissive_policies). `meal_items_owner_all` (FOR ALL) and
-- `meal_items_friends_select` both applied to SELECT for `authenticated`.
-- Same access as before: owner full access; friends read the dishes of a meal the
-- owner shared today (20261113001200_friends_meal_items_fk_indexes.sql).
-- =============================================================================

drop policy if exists meal_items_owner_all on public.meal_items;
drop policy if exists meal_items_friends_select on public.meal_items;

create policy meal_items_select on public.meal_items
  for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.meal_entries me
                    where me.id = meal_entry_id
                      and me.user_id <> (select auth.uid())
                      and me.is_shared
                      and me.local_date = private.user_today(me.user_id)
                      and private.are_friends((select auth.uid()), me.user_id)));

create policy meal_items_owner_insert on public.meal_items
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.meal_entries me
                          where me.id = meal_entry_id and me.user_id = (select auth.uid())));

create policy meal_items_owner_update on public.meal_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.meal_entries me
                          where me.id = meal_entry_id and me.user_id = (select auth.uid())));

create policy meal_items_owner_delete on public.meal_items
  for delete to authenticated
  using (user_id = (select auth.uid()));
