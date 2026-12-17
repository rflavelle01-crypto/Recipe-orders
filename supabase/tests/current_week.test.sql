-- The current week on Home and Tonight (milestone 6). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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

-- Home reads the finished week by its Monday
select is((select id::text from public.weeks where week_start = (select week_start from public.weeks where id::text = (select v from t where k = 'w1')) and status in ('current', 'past')),
  (select v from t where k = 'w1'), 'the finished week is found by its Monday');
reset role;

-- A stranger can't see or change it
select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1')), 0, 'another household cannot see the missed items');
update public.missed_items set topped_up_at = null where week_id::text = (select v from t where k = 'w1');
select is((select count(*)::int from public.weeks where id::text = (select v from t where k = 'w1')), 0, 'another household cannot see the week');
reset role;
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1') and topped_up_at is not null), 1, 'nor untick its top-ups');

-- Choosing tonight's dinner with no finished week this Monday starts one
select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
insert into t select 'monday', (date_trunc('week', now() at time zone 'Europe/London'))::date::text;
insert into t select 's1', public.start_current_week((select v from t where k = 'monday')::date);
select is((select status from public.weeks where id::text = (select v from t where k = 's1')), 'current', 'a new household can start this week');
select is((select count(*)::int from public.week_days where week_id::text = (select v from t where k = 's1') and kind is null), 7, 'with seven empty days');
select is(public.start_current_week((select v from t where k = 'monday')::date)::text, (select v from t where k = 's1'), 'asking again gives the same week');
insert into t select 'p1', public.ensure_plan_week();
select is((select week_start from public.weeks where id::text = (select v from t where k = 'p1')), (select v from t where k = 'monday')::date + 7, 'and the plan is the week after');
select throws_ok(format('select public.start_current_week(%L)', (select v from t where k = 'monday')::date + 1), '22023', null, 'weeks start on a Monday');
reset role;

select * from finish();
rollback;
