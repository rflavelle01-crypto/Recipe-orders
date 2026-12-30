-- Plan any dates (milestone 10). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email, aud, role) values
  ('dddddddd-0000-0000-0000-000000000001', 'dates@example.test', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000000002', 'other@example.test', 'authenticated', 'authenticated');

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
insert into t select 'fajitas', id from public.recipes where household_id = public.my_household() and name = 'Chicken fajitas';
insert into t select 'chicken', id from public.ingredients where slug = 'chicken' and household_id is null;
insert into t select 'coconut', id from public.ingredients where slug = 'coconut' and household_id is null;
insert into t select 'w1', public.ensure_plan_week();
select is((select day_count from public.weeks where id::text = (select v from t where k = 'w1')), 7, 'a first plan runs 7 days');

-- Plan the second day, and mark it on the Gaps step
update public.week_days set kind = 'meal', recipe_id = (select v from t where k = 'fajitas')::uuid
 where week_id::text = (select v from t where k = 'w1') and weekday = 1;
insert into public.gap_resolutions (week_id, weekday, choice) values ((select v from t where k = 'w1')::uuid, 1, 'later');

-- Moving the dates: days keep their dates, the rest go or start empty
select lives_ok(format('select public.set_plan_dates(%L, %L, 3)', (select v from t where k = 'w1'), public.plan_today() + 1), 'dates can change');
select is((select array_agg(coalesce(kind, '-') order by weekday) from public.week_days where week_id::text = (select v from t where k = 'w1')),
  array['meal', '-', '-'], 'a dinner stays on its date');
select is((select weekday from public.gap_resolutions where week_id::text = (select v from t where k = 'w1')), 0, 'and so does its gap choice');
select is((select week_end from public.weeks where id::text = (select v from t where k = 'w1')), public.plan_today() + 3, 'the plan ends on its last day');
select throws_ok(format('select public.set_plan_dates(%L, %L, 3)', (select v from t where k = 'w1'), public.plan_today() - 1), '22023', null, 'a plan can''t start in the past');
select throws_ok(format('select public.set_plan_dates(%L, %L, 22)', (select v from t where k = 'w1'), public.plan_today()), '22023', null, 'or run over 21 days');

-- Finishing: the next plan starts after it, as long as it
insert into t select 'w2', public.finish_plan_week((select v from t where k = 'w1')::uuid, '{}', '{}', '[]');
select is((select week_start || ' ' || day_count from public.weeks where id::text = (select v from t where k = 'w2')),
  (public.plan_today() + 4) || ' 3', 'the next plan follows the finished one');

-- Planning over a finished plan's dates: its dinners come in as already bought
select public.set_plan_dates((select v from t where k = 'w2')::uuid, public.plan_today() + 1, 2);
select is((select kind || ' ' || bought_kind || ' ' || (bought_recipe_id::text = (select v from t where k = 'fajitas')) from public.week_days
            where week_id::text = (select v from t where k = 'w2') and weekday = 0), 'meal meal true', 'a shopped dinner comes in as bought');
select is((select count(*)::int from public.week_days where week_id::text = (select v from t where k = 'w2') and weekday = 1 and kind is null and bought_kind is null),
  1, 'a date with nothing set starts empty');

-- Changing a finished day from Home
select lives_ok(format('select public.change_finished_day(%L, 0, %L, null, 2, %L, %L)', (select v from t where k = 'w1'), 'no_meal',
  jsonb_build_array(jsonb_build_object('ingredient_id', (select v from t where k = 'chicken'), 'qty', 400, 'note', 'Not used: Chicken fajitas')),
  array[(select v from t where k = 'coconut')]), 'a finished day can change');
select is((select kind from public.week_days where week_id::text = (select v from t where k = 'w1') and weekday = 0), 'no_meal', 'the finished plan has the new choice');
select is((select was_kind || ' ' || (was_recipe_id::text = (select v from t where k = 'fajitas')) from public.week_days where week_id::text = (select v from t where k = 'w1') and weekday = 0),
  'meal true', 'it remembers the dinner it was confirmed with');
select is((select was_kind from public.week_days where week_id::text = (select v from t where k = 'w2') and weekday = 0), 'meal', 'so does the plan in progress');
select is((select qty || ' ' || status from public.stock_items where week_id::text = (select v from t where k = 'w2')), '400 have', 'what isn''t used goes to the next stock take, at home');
select is((select kind || ' ' || bought_kind from public.week_days where week_id::text = (select v from t where k = 'w2') and weekday = 0), 'no_meal no_meal', 'the plan in progress follows');
select is((select count(*)::int from public.missed_items where week_id::text = (select v from t where k = 'w1') and ingredient_id::text = (select v from t where k = 'coconut')),
  1, 'what the new dinner needs goes on the top-up list');
select public.change_finished_day((select v from t where k = 'w1')::uuid, 0, 'no_meal', null, 2,
  jsonb_build_array(jsonb_build_object('ingredient_id', (select v from t where k = 'chicken'), 'qty', -400, 'note', '')), '{}');
select is((select count(*)::int from public.stock_items where week_id::text = (select v from t where k = 'w2')), 0, 'stock used up is taken off');
select is((select was_recipe_id::text from public.week_days where week_id::text = (select v from t where k = 'w1') and weekday = 0), (select v from t where k = 'fajitas'), 'a second change keeps the first dinner');

-- Missed by day: an item to buy for one changed dinner is only missing from that dinner
create function pg_temp.missed(p_slot text) returns text language sql as
  $f$ select coalesce(days::text, 'every') || case when topped_up_at is null then '' else ' got' end from public.missed_items
      where week_id::text = (select v from t where k = 'w1') and ingredient_id::text = (select v from t where k = p_slot) $f$;
create function pg_temp.change(p_day int, p_topup text) returns void language sql as
  $f$ select public.change_finished_day((select v from t where k = 'w1')::uuid, p_day, 'no_meal', null, 2, '[]',
      case when p_topup is null then '{}'::uuid[] else array[(select v from t where k = p_topup)::uuid] end) $f$;
select is(pg_temp.missed('coconut'), null, 'changing a day again takes back what it was waiting for');
select pg_temp.change(0, 'coconut');
select is(pg_temp.missed('coconut'), '{0}', 'an item for a changed day is for that day');
select pg_temp.change(1, 'coconut');
select is(pg_temp.missed('coconut'), '{0,1}', 'two days can wait for it');
select pg_temp.change(0, null);
select is(pg_temp.missed('coconut'), '{1}', 'one of them changing leaves the other');
update public.missed_items set topped_up_at = now() where week_id::text = (select v from t where k = 'w1');
select pg_temp.change(0, 'coconut');
select is(pg_temp.missed('coconut'), '{0}', 'once bought, only the new day needs more');
update public.missed_items set days = null where week_id::text = (select v from t where k = 'w1');
select pg_temp.change(1, 'coconut');
select is(pg_temp.missed('coconut'), 'every', 'one missed for every dinner covers the day');
select pg_temp.change(1, null);
select is(pg_temp.missed('coconut'), 'every', 'and stays when that day changes');
update public.missed_items set topped_up_at = now() where week_id::text = (select v from t where k = 'w1');
select pg_temp.change(1, null);
select is(pg_temp.missed('coconut'), 'every got', 'as does one already bought');
-- Food that comes back is at home, whatever the stock take said (20270103000000)
create function pg_temp.freed(p_status text) returns text language plpgsql as $f$
begin
  delete from public.stock_items where week_id::text = (select v from t where k = 'w2');
  insert into public.stock_items (week_id, ingredient_id, qty, note, status, position)
    values ((select v from t where k = 'w2')::uuid, (select v from t where k = 'chicken')::uuid, 100, '', p_status, 0);
  perform public.change_finished_day((select v from t where k = 'w1')::uuid, 0, 'no_meal', null, 2,
    jsonb_build_array(jsonb_build_object('ingredient_id', (select v from t where k = 'chicken'), 'qty', 400, 'note', '')), '{}');
  return (select qty || ' ' || status from public.stock_items where week_id::text = (select v from t where k = 'w2'));
end $f$;
select is(pg_temp.freed(null), '500 have', 'freed food joins what isn''t checked yet, and is at home');
select is(pg_temp.freed('gone'), '400 have', 'and replaces what was gone');
-- Not decided yet: the day is emptied, here and in the plan in progress
select public.change_finished_day((select v from t where k = 'w1')::uuid, 0, null, null, 2, '[]', '{}');
select is((select coalesce(kind, 'none') || ' ' || coalesce(was_kind, 'none') from public.week_days where week_id::text = (select v from t where k = 'w1') and weekday = 0), 'none none', 'a shopped day can go back to not decided');
select is((select coalesce(kind, 'none') || ' ' || coalesce(bought_kind, 'none') from public.week_days where week_id::text = (select v from t where k = 'w2') and weekday = 0), 'none none', 'the plan in progress follows');
reset role;

-- Another household can't change it
select pg_temp.login('dddddddd-0000-0000-0000-000000000002');
select throws_ok(format('select public.change_finished_day(%L, 0, %L, null, 2, %L, %L)', (select v from t where k = 'w1'), 'no_meal', '[]', '{}'),
  'P0002', null, 'another household cannot change the day');
reset role;

select * from finish();
rollback;
