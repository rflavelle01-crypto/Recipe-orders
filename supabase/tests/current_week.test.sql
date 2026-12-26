-- The current week on Home and Tonight (milestone 6). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'cook@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'stranger@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
select public.ensure_household();
reset role;

select pg_temp.login('eeeeeeee-0000-0000-0000-000000000001');
select public.ensure_household();
insert into t select 'w1', public.ensure_plan_week();
insert into t select 'coconut', id from public.ingredients where slug = 'coconut' and household_id is null;
insert into t select 'lime', id from public.ingredients where slug = 'lime' and household_id is null;
insert into t select 'w2', public.finish_plan_week(
  (select v from t where k = 'w1')::uuid,
  array[(select v from t where k = 'lime')::uuid, (select v from t where k = 'coconut')::uuid],
  '{}', '[]');

select is(
  (select array_agg(ingredient_id::text order by position) from public.missed_items where week_id::text = (select v from t where k = 'w1')),
  array[(select v from t where k = 'lime'), (select v from t where k = 'coconut')],
  'missed items keep the order they were missed in');

-- Topping up on Home
update public.missed_items set topped_up_at = now()
 where week_id::text = (select v from t where k = 'w1') and ingredient_id::text = (select v from t where k = 'coconut');
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1') and topped_up_at is not null), 1, 'a member can tick a top-up item');

-- Changing tonight's dinner in the current week
insert into public.week_days (week_id, weekday, kind, serves) values ((select v from t where k = 'w1')::uuid, 2, 'no_meal', 2)
on conflict (week_id, weekday) do update set kind = excluded.kind, recipe_id = null;
select is((select kind from public.week_days where week_id::text = (select v from t where k = 'w1') and weekday = 2), 'no_meal', 'a member can change a day of the current week');

-- Home reads the finished plan covering today
select is((select week_id::text from public.calendar_day((select household_id from public.weeks where id::text = (select v from t where k = 'w1')), (select week_start from public.weeks where id::text = (select v from t where k = 'w1')))),
  (select v from t where k = 'w1'), 'the finished plan covers its first day');
reset role;

-- A stranger can't see or change it
select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1')), 0, 'another household cannot see the missed items');
update public.missed_items set topped_up_at = null where week_id::text = (select v from t where k = 'w1');
select is((select count(*)::int from public.weeks where id::text = (select v from t where k = 'w1')), 0, 'another household cannot see the week');
reset role;
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1') and topped_up_at is not null), 1, 'nor untick its top-ups');

-- Choosing tonight's dinner when no finished plan covers today: a one-day plan for today
select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
insert into t select 'p1', public.ensure_plan_week();
select is(public.start_today(public.plan_today()), null, 'not while the plan in progress covers today');
select lives_ok(format('select public.set_plan_dates(%L, %L, 3)', (select v from t where k = 'p1'), public.plan_today() + 1), 'the plan can move to tomorrow');
insert into t select 's1', public.start_today(public.plan_today());
select is((select status || ' ' || day_count from public.weeks where id::text = (select v from t where k = 's1')), 'current 1', 'then today gets a finished one-day plan');
select is(public.start_today(public.plan_today())::text, (select v from t where k = 's1'), 'asking again gives the same plan');
reset role;

select * from finish();
rollback;
