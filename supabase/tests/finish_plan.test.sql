-- Shop ticks, gap choices and finishing the plan (milestone 5). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('dddddddd-0000-0000-0000-000000000001', 'shopper@example.test', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000000002', 'stranger@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('dddddddd-0000-0000-0000-000000000002');
select public.ensure_household();
reset role;

select pg_temp.login('dddddddd-0000-0000-0000-000000000001');
select public.ensure_household();
insert into t select 'w1', public.ensure_plan_week();
insert into t select 'coconut', id from public.ingredients where slug = 'coconut' and household_id is null;
insert into t select 'halloumi', id from public.ingredients where slug = 'halloumi' and household_id is null;
insert into t select 'milk', id from public.regulars where slug = 'milk';

-- Ticks and gap choices are plain rows under the household's RLS
insert into public.shopping_ticks (week_id, item_key, ticked)
values ((select v from t where k = 'w1')::uuid, 'ing:' || (select v from t where k = 'halloumi'), true),
       ((select v from t where k = 'w1')::uuid, 'reg:' || (select v from t where k = 'milk'), true);
select is((select count(*)::int from public.shopping_ticks where week_id::text = (select v from t where k = 'w1')), 2, 'a member can tick items');
insert into public.gap_resolutions (week_id, weekday, choice) values ((select v from t where k = 'w1')::uuid, 1, 'later');
select is((select choice from public.gap_resolutions where week_id::text = (select v from t where k = 'w1')), 'later', 'a member can choose a fix');
reset role;

-- A stranger can't see the ticks or finish the plan
select pg_temp.login('dddddddd-0000-0000-0000-000000000002');
select is((select count(*)::int from public.shopping_ticks where week_id::text = (select v from t where k = 'w1')), 0, 'another household cannot see the ticks');
select throws_ok(format('select public.finish_plan_week(%L, %L, %L, %L)', (select v from t where k = 'w1'), '{}', '{}', '[]'), 'P0002', null, 'another household cannot finish the plan');
reset role;

-- Finishing: the plan becomes current, a fresh plan follows it
select pg_temp.login('dddddddd-0000-0000-0000-000000000001');
insert into t select 'w2', public.finish_plan_week(
  (select v from t where k = 'w1')::uuid,
  array[(select v from t where k = 'coconut')::uuid],
  array[(select v from t where k = 'coconut')::uuid],
  jsonb_build_array(jsonb_build_object('ingredient_id', (select v from t where k = 'halloumi'), 'qty', 225, 'note', 'Not used by any dinner')));
select is((select status from public.weeks where id::text = (select v from t where k = 'w1')), 'current', 'the finished plan is the current week');
select isnt((select finished_at from public.weeks where id::text = (select v from t where k = 'w1')), null, 'with the time it was finished');
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1') and topped_up_at is null), 1, 'missed items are kept for the top-up list');
select is((select status from public.weeks where id::text = (select v from t where k = 'w2')), 'plan', 'a fresh plan starts');
select is((select week_start from public.weeks where id::text = (select v from t where k = 'w2')),
  (select week_start + 7 from public.weeks where id::text = (select v from t where k = 'w1')), 'for the week after');
select is((select count(*)::int from public.week_days where week_id::text = (select v from t where k = 'w2') and kind is null), 7, 'with an empty week');
select is((select from_week_id::text from public.carry_over where week_id::text = (select v from t where k = 'w2')), (select v from t where k = 'w1'), 'Buy later items carry over');
select is((select note from public.stock_items where week_id::text = (select v from t where k = 'w2')), 'Not used by any dinner', 'leftovers seed the stock take');
select is((select count(*)::int from public.shopping_ticks where week_id::text = (select v from t where k = 'w2')), 0, 'nothing is ticked on the fresh plan');
select throws_ok(format('select public.finish_plan_week(%L, %L, %L, %L)', (select v from t where k = 'w1'), '{}', '{}', '[]'), 'P0002', null, 'a plan can only be finished once');

-- Finishing again: finished plans can overlap, so the earlier one stays finished
insert into t select 'w3', public.finish_plan_week((select v from t where k = 'w2')::uuid, '{}', '{}', '[]');
select is((select status from public.weeks where id::text = (select v from t where k = 'w1')), 'current', 'the earlier plan stays finished');
select is((select week_start from public.weeks where id::text = (select v from t where k = 'w3')),
  (select week_start + 7 from public.weeks where id::text = (select v from t where k = 'w2')), 'and the next plan follows the new current week');

select * from finish();
rollback;
