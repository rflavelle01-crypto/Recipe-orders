-- The plan week (milestone 4). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, aud, role) values
  ('cccccccc-0000-0000-0000-000000000001', 'planner@example.test', 'authenticated', 'authenticated'),
  ('cccccccc-0000-0000-0000-000000000002', 'neighbour@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

-- Anonymous users can't make one
set local role anon;
select throws_ok('select public.ensure_plan_week()', '42501', null, 'anon cannot create a plan week');
reset role;

-- The neighbour has a household of their own
select pg_temp.login('cccccccc-0000-0000-0000-000000000002');
select public.ensure_household();
reset role;

select pg_temp.login('cccccccc-0000-0000-0000-000000000001');
insert into t select 'h', public.ensure_household();
insert into t select 'w', public.ensure_plan_week();

-- First plan: next week, empty, regulars at their defaults, nothing to check
select is((select week_start from public.weeks where id::text = (select v from t where k = 'w')),
  date_trunc('week', now() at time zone 'Europe/London')::date + 7, 'a new household plans next week');
select is((select status from public.weeks where id::text = (select v from t where k = 'w')), 'plan', 'status is plan');
select is((select count(*)::int from public.week_days where week_id::text = (select v from t where k = 'w') and kind is null and serves = 2), 7, 'seven empty days for 2');
select is((select count(*)::int from public.week_regulars where week_id::text = (select v from t where k = 'w')), 6, 'every regular is listed');
select is((select count(*)::int from public.week_regulars where week_id::text = (select v from t where k = 'w') and "on"), 3, 'milk, bread and eggs ticked');
select is((select count(*)::int from public.stock_items where week_id::text = (select v from t where k = 'w')), 0, 'the first stock take starts empty');
select is(public.ensure_plan_week()::text, (select v from t where k = 'w'), 'asking again returns the same week');

-- Editing it directly
insert into t select 'fajitas', id from public.recipes where household_id::text = (select v from t where k = 'h') and name = 'Chicken fajitas';
insert into t select 'halloumi', id from public.ingredients where slug = 'halloumi' and household_id is null;
update public.week_days set kind = 'meal', recipe_id = (select v from t where k = 'fajitas')::uuid, serves = 4
 where week_id::text = (select v from t where k = 'w') and weekday = 1;
select is((select serves from public.week_days where week_id::text = (select v from t where k = 'w') and weekday = 1), 4, 'a member can plan a day');
select throws_ok(
  format('update public.week_days set kind = %L, recipe_id = (select id from public.recipes where household_id is null limit 1) where week_id = %L and weekday = 2', 'meal', (select v from t where k = 'w')),
  null, null, 'a starter recipe cannot be planned directly');
insert into public.stock_items (week_id, ingredient_id, qty, note, status, added_by_user)
values ((select v from t where k = 'w')::uuid, (select v from t where k = 'halloumi')::uuid, 225, 'Added by you', 'have', true);
select is((select status from public.stock_items where week_id::text = (select v from t where k = 'w')), 'have', 'a member can add stock');
update public.weeks set plan_step = 1, plan_step_max = 1 where id::text = (select v from t where k = 'w');
select is((select plan_step_max from public.weeks where id::text = (select v from t where k = 'w')), 1, 'a member can move the step on');
reset role;

-- The neighbour can't see or touch it
select pg_temp.login('cccccccc-0000-0000-0000-000000000002');
select is((select count(*)::int from public.weeks where id::text = (select v from t where k = 'w')), 0, 'another household cannot see the week');
update public.week_days set serves = 1 where week_id::text = (select v from t where k = 'w');
select throws_ok(
  format('insert into public.stock_items (week_id, ingredient_id, qty) values (%L, %L, 1)', (select v from t where k = 'w'), (select v from t where k = 'halloumi')),
  '42501', null, 'another household cannot add stock');
select isnt(public.ensure_plan_week()::text, (select v from t where k = 'w'), 'another household gets its own plan week');
reset role;
select is((select serves from public.week_days where week_id::text = (select v from t where k = 'w') and weekday = 1), 4, 'another household cannot change the days');

-- Once the plan is the current week, the next plan follows it, seeded with leftovers
select pg_temp.login('cccccccc-0000-0000-0000-000000000001');
update public.weeks set status = 'current' where id::text = (select v from t where k = 'w');
insert into t select 'w2', public.ensure_plan_week(jsonb_build_array(
  jsonb_build_object('ingredient_id', (select v from t where k = 'halloumi'), 'qty', 225, 'note', 'Not used by any dinner'),
  jsonb_build_object('ingredient_id', (select id from public.ingredients where slug = 'chicken' and household_id is null), 'qty', 0, 'note', 'nothing left')));
select is((select week_start from public.weeks where id::text = (select v from t where k = 'w2')),
  (select week_start + 7 from public.weeks where id::text = (select v from t where k = 'w')), 'the next plan is the week after the current one');
select is((select count(*)::int from public.stock_items where week_id::text = (select v from t where k = 'w2')), 1, 'leftovers seed the stock take, empty amounts dropped');
select is((select note from public.stock_items where week_id::text = (select v from t where k = 'w2')), 'Not used by any dinner', 'with their note, unanswered');

select * from finish();
rollback;
