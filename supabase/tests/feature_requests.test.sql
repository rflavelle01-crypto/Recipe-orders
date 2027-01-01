-- Asking for a feature that's coming soon. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('acacacac-0000-0000-0000-000000000001', 'one@example.test', 'authenticated', 'authenticated'),
  ('acacacac-0000-0000-0000-000000000002', 'two@example.test', 'authenticated', 'authenticated');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

select pg_temp.login('acacacac-0000-0000-0000-000000000001');
select lives_ok($$insert into public.feature_requests (feature) values ('online_ideas')$$, 'you can ask');
select lives_ok($$insert into public.feature_requests (feature) values ('cookbook_photo')$$, 'for each feature');
select throws_ok($$insert into public.feature_requests (feature) values ('online_ideas')$$, '23505', null, 'once');
select throws_ok($$insert into public.feature_requests (feature) values ('anything')$$, '23514', null, 'only for what is offered');
select throws_ok($$insert into public.feature_requests (feature, user_id) values ('online_ideas', 'acacacac-0000-0000-0000-000000000002')$$, '42501', null, 'not for someone else');
select throws_ok($$delete from public.feature_requests$$, '42501', null, 'it stays');
select is((select count(*)::int from public.feature_requests), 2, 'you see your own');
reset role;
select pg_temp.login('acacacac-0000-0000-0000-000000000002');
select is((select count(*)::int from public.feature_requests), 0, 'nobody else does');
reset role;
set local role anon;
select throws_ok($$select * from public.feature_requests$$, '42501', null, 'nor without signing in');
reset role;

select * from finish();
rollback;
