-- ---------------------------------------------------------------------------
-- Recipe import (milestone 7).
--
-- Cookbook photos go to the private recipe-photos bucket, in a folder named after the household
-- (<household id>/<file>). The import-photo Edge Function reads a photo as the signed-in user and
-- deletes it once read. Only members of the household can add, read or delete its photos.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy recipe_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = public.my_household()::text);
create policy recipe_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = public.my_household()::text);
create policy recipe_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = public.my_household()::text);
