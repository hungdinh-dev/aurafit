-- System pictures of library foods (NUT-23, PO 17/12; canvas 3b and 92 "Ảnh món").
-- Built-in and Viện Dinh dưỡng foods follow the system: one picture per food, the same for every
-- user, set only by admins. Users keep their own photos for the foods they made (Món của tôi), so
-- nobody's upload copies a picture per user for the shared library.
--
--   1. Bucket `food-images`: public read (the app shows pictures to signed-out visitors too),
--      1 MB a file, WebP / JPEG / PNG. Admins with an editing role write through Storage.
--   2. `food_images`: food id → path in the bucket. Everyone reads it; only the admin RPCs write.
--   3. admin_set_food_image / admin_remove_food_image: return the path they replace so the app
--      can delete that file (SQL cannot delete Storage objects).
--   4. food_photos: new rows only for "mine:<saved food id>". Older rows for library foods stay
--      until removed; the app no longer reads them.

-- 1. Bucket ------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-images', 'food-images', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Whether the caller may change library pictures. Used by the Storage policies (which run as the
-- caller, who cannot run private.admin_role() directly) and by the app to show the button.
create or replace function public.can_edit_food_images()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.admin_role() in ('owner', 'admin', 'content_editor'), false);
$$;
revoke all on function public.can_edit_food_images() from public, anon;
grant execute on function public.can_edit_food_images() to authenticated;

-- Listing / replacing / deleting objects also needs select. Reading the pictures goes through the
-- public URL and needs no policy.
create policy food_images_editor_select on storage.objects
  for select to authenticated
  using (bucket_id = 'food-images' and (select public.can_edit_food_images()));
create policy food_images_editor_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'food-images' and (select public.can_edit_food_images()));
create policy food_images_editor_update on storage.objects
  for update to authenticated
  using (bucket_id = 'food-images' and (select public.can_edit_food_images()))
  with check (bucket_id = 'food-images' and (select public.can_edit_food_images()));
create policy food_images_editor_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'food-images' and (select public.can_edit_food_images()));

-- 2. Table -------------------------------------------------------------------------------------
create table if not exists public.food_images (
  -- Library id: built-in ("pho-bo") or Viện Dinh dưỡng ("vdd:dish:HAN-123002"). No foreign key:
  -- reloading food_catalog must not drop the pictures; admin_set_food_image checks the id.
  food_id text primary key check (char_length(food_id) between 1 and 200 and food_id not like 'mine:%'),
  -- `<food id with ":" as "_">/<time>.<ext>` in food-images. A new upload gets a new path, so
  -- browsers and the CDN never show the previous picture from cache.
  path text not null check (char_length(path) between 3 and 300),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.food_images is
  'System picture of a library food (NUT-23). Public read; written only by admin_set_food_image / admin_remove_food_image.';
alter table public.food_images enable row level security;
create policy food_images_read on public.food_images for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.food_images from anon, authenticated;
grant select on public.food_images to anon, authenticated;

-- 3. Admin RPCs --------------------------------------------------------------------------------
-- Points a library food at an uploaded picture. Returns the path it replaces (null if none).
create or replace function public.admin_set_food_image(p_food_id text, p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  perform private.require_admin(array['owner', 'admin', 'content_editor']);
  if not exists (select 1 from public.food_catalog c where c.id = p_food_id) then
    raise exception 'unknown_food' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> replace(p_food_id, ':', '_')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'food-images' and o.name = p_path) then
    raise exception 'bad_path' using errcode = '22023';
  end if;
  select i.path into v_old from public.food_images i where i.food_id = p_food_id;
  insert into public.food_images (food_id, path, updated_by, updated_at)
  values (p_food_id, p_path, auth.uid(), now())
  on conflict (food_id) do update set path = excluded.path, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return nullif(v_old, p_path);
end;
$$;
revoke all on function public.admin_set_food_image(text, text) from public, anon;
grant execute on function public.admin_set_food_image(text, text) to authenticated;

-- Back to the emoji picture. Returns the path of the file to delete (null if there was none).
create or replace function public.admin_remove_food_image(p_food_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  perform private.require_admin(array['owner', 'admin', 'content_editor']);
  delete from public.food_images i where i.food_id = p_food_id returning i.path into v_old;
  return v_old;
end;
$$;
revoke all on function public.admin_remove_food_image(text) from public, anon;
grant execute on function public.admin_remove_food_image(text) to authenticated;

-- 4. Users' own photos: only for their own foods from now on --------------------------------
alter table public.food_photos
  add constraint food_photos_own_foods_only check (food_key like 'mine:%') not valid;
