-- Up to 3 photos per meal (NUT-24, PO 17/12; canvas 61c "Ảnh bữa ăn").
-- photo_path stays the cover (Diary row, AI analysis, friends); extra_photo_paths holds up to two
-- more. Kept on the meal row instead of a separate table so undo of a deleted meal, moving items
-- and every reader of meal_entries keep working unchanged.
--
-- Files live in the owner's folder of the private meal-photos bucket like the cover: the app
-- uploads a ≤ 1024 px JPEG (~150 KB) plus a 320 px thumbnail next to it ("<name>.thumb.jpg").

alter table public.meal_entries
  add column if not exists extra_photo_paths text[] not null default '{}';

alter table public.meal_entries
  add constraint meal_entries_extra_photos_max check (cardinality(extra_photo_paths) <= 2),
  -- Extra photos only next to a cover: removing the cover promotes the next photo.
  add constraint meal_entries_extra_photos_need_cover check (photo_path is not null or cardinality(extra_photo_paths) = 0);

comment on column public.meal_entries.extra_photo_paths is
  'NUT-24: up to 2 more photos of the meal (paths in meal-photos/<user_id>/), after the cover in photo_path.';

-- Every photo path must live in the owner's storage folder (as photo_path already must).
drop policy if exists meal_entries_owner_insert on public.meal_entries;
drop policy if exists meal_entries_owner_update on public.meal_entries;

create policy meal_entries_owner_insert on public.meal_entries
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and (photo_path is null or photo_path like (select auth.uid())::text || '/%')
              and (select coalesce(bool_and(p like (select auth.uid())::text || '/%' and char_length(p) <= 300), true)
                     from unnest(extra_photo_paths) as p));
create policy meal_entries_owner_update on public.meal_entries
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and (photo_path is null or photo_path like (select auth.uid())::text || '/%')
              and (select coalesce(bool_and(p like (select auth.uid())::text || '/%' and char_length(p) <= 300), true)
                     from unnest(extra_photo_paths) as p));
