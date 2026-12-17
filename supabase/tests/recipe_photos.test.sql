-- Cookbook photo storage (recipe import). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

select is((select public from storage.buckets where id = 'recipe-photos'), false, 'the bucket is private');
select is((select file_size_limit from storage.buckets where id = 'recipe-photos'), 5242880::bigint, 'photos are capped at 5 MB');
select is((select allowed_mime_types from storage.buckets where id = 'recipe-photos'), array['image/jpeg', 'image/png', 'image/webp'], 'only JPEG, PNG and WebP');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
create temp table ha as select public.ensure_household() as id;
grant select on ha to authenticated;
reset role;
select pg_temp.login('22222222-2222-2222-2222-222222222222');
create temp table hb as select public.ensure_household() as id;
grant select on hb to authenticated;
reset role;

-- A uploads into their household's folder, not anyone else's
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('recipe-photos', '%s/page.jpg', auth.uid()::text)$$, (select id from ha)),
  'A can upload to their household folder');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('recipe-photos', '%s/page.jpg', auth.uid()::text)$$, (select id from hb)),
  '42501', null, 'A cannot upload to another household''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('recipe-photos', 'page.jpg', auth.uid()::text)$$,
  '42501', null, 'A cannot upload outside a household folder');
select is((select count(*) from storage.objects where bucket_id = 'recipe-photos')::int, 1, 'A sees their photo');
reset role;

-- B cannot see or delete it. (The Storage API sets this flag for its own deletes.)
select set_config('storage.allow_delete_query', 'true', true);
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select is((select count(*) from storage.objects where bucket_id = 'recipe-photos')::int, 0, 'B cannot see A''s photo');
delete from storage.objects where bucket_id = 'recipe-photos';
reset role;
select is((select count(*) from storage.objects where bucket_id = 'recipe-photos')::int, 1, 'B cannot delete A''s photo');

-- Anonymous visitors get nothing; A can delete their own (the function does, once read)
set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'recipe-photos')::int, 0, 'anon sees no photos');
reset role;
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from storage.objects where bucket_id = 'recipe-photos';
reset role;
select is((select count(*) from storage.objects where bucket_id = 'recipe-photos')::int, 0, 'A can delete their photo');

select * from finish();
rollback;
