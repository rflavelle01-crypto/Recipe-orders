-- Hand over the shop (milestone 11). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role) values
  ('ffffffff-0000-0000-0000-000000000001', 'planner@example.test', 'authenticated', 'authenticated'),
  ('ffffffff-0000-0000-0000-000000000002', 'shopper@example.test', 'authenticated', 'authenticated'),
  ('ffffffff-0000-0000-0000-000000000003', 'stranger@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

-- The planner and the shopper share a planner.
select pg_temp.login('ffffffff-0000-0000-0000-000000000001');
select public.ensure_household();
insert into t select 'w', public.ensure_plan_week();
insert into t select 'token', token from public.get_invite();
reset role;
select pg_temp.login('ffffffff-0000-0000-0000-000000000002');
select public.accept_invite((select v from t where k = 'token'));
reset role;

-- Not handed over yet: finishing the shop records nothing.
select pg_temp.login('ffffffff-0000-0000-0000-000000000002');
select public.shop_handover((select v from t where k = 'w')::uuid, 'shop_done');
select is((select shop_done_by from public.weeks where id::text = (select v from t where k = 'w')), null, 'a shop not handed over records no handover');
reset role;

select pg_temp.login('ffffffff-0000-0000-0000-000000000001');
select lives_ok(format('select public.shop_handover(%L, %L)', (select v from t where k = 'w'), 'handed_over'), 'the planner hands the shop over');
reset role;

select pg_temp.login('ffffffff-0000-0000-0000-000000000002');
select is((select handed_over_by::text from public.weeks where id::text = (select v from t where k = 'w')), 'ffffffff-0000-0000-0000-000000000001', 'the shopper sees who handed it over');
select public.shop_handover((select v from t where k = 'w')::uuid, 'shop_done');
select is((select shop_done_by::text from public.weeks where id::text = (select v from t where k = 'w')), 'ffffffff-0000-0000-0000-000000000002', 'finishing the shop records who did it');
reset role;

select pg_temp.login('ffffffff-0000-0000-0000-000000000001');
select public.shop_handover((select v from t where k = 'w')::uuid, 'handed_over');
select is((select shop_done_at from public.weeks where id::text = (select v from t where k = 'w')), null, 'handing over again starts afresh');
select throws_ok(format('select public.shop_handover(%L, %L)', (select v from t where k = 'w'), 'other'), '22023', null, 'only known events');
reset role;

select pg_temp.login('ffffffff-0000-0000-0000-000000000003');
select public.ensure_household();
select throws_ok(format('select public.shop_handover(%L, %L)', (select v from t where k = 'w'), 'handed_over'), 'P0002', null, 'another household cannot hand it over');
reset role;

select * from finish();
rollback;
