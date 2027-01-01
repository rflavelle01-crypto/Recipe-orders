-- Row-level security and household bootstrap. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Two users in two households
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'c@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

-- Anonymous users see nothing and can't bootstrap
set local role anon;
select is((select count(*) from public.recipes)::int, 0, 'anon sees no recipes');
select throws_ok('select public.ensure_household()', '42501', null, 'anon cannot call ensure_household');
reset role;

-- User A bootstraps a household with starter content
select pg_temp.login('11111111-1111-1111-1111-111111111111');
create temp table ha as select public.ensure_household() as id;
select is((select public.ensure_household()), (select id from ha), 'ensure_household is idempotent');
select is((select count(*) from public.households)::int, 1, 'A sees one household');
select is((select count(*) from public.recipes where household_id = (select id from ha))::int, 8, 'A gets 8 starter recipes');
select is((select count(*) from public.recipe_steps rs join public.recipes r on r.id = rs.recipe_id where r.household_id = (select id from ha))::int,
  (select count(*) from public.recipe_steps rs join public.recipes r on r.id = rs.recipe_id where r.household_id is null)::int, 'steps copied');
select is((select count(*) from public.usual_week)::int, 7, 'A gets a 7-day usual week');
select is((select count(*) from public.usual_week where kind = 'no_meal')::int, 1, 'usual week has one No meal needed day (Friday)');
select ok((select bool_and(r.household_id = (select id from ha)) from public.usual_week u join public.recipes r on r.id = u.recipe_id), 'usual week points at A''s copies');
select is((select count(*) from public.regulars where default_on)::int, 3, 'three regulars on by default');
select is((select count(*) from public.ingredients where household_id is null)::int, 488, 'shared catalogue readable');

insert into public.weeks (household_id, week_start, status) values ((select id from ha), '2026-11-16', 'plan');
select lives_ok($$insert into public.week_days (week_id, weekday, kind, recipe_id, serves)
  select w.id, 0, 'meal', r.id, 2 from public.weeks w, public.recipes r where r.household_id is not null and r.name = 'Chicken fajitas' limit 1$$, 'A plans a dinner');
select throws_ok($$insert into public.week_days (week_id, weekday, kind, recipe_id, serves)
  select w.id, 1, 'meal', r.id, 2 from public.weeks w, public.recipes r where r.household_id is null limit 1$$, 'P0001', null, 'A cannot plan a starter recipe directly');
select throws_ok($$insert into public.weeks (household_id, week_start, day_count, status) values ((select id from ha), '2026-11-17', 22, 'past')$$, '23514', null, 'plans run at most 21 days');
reset role;

-- User B: separate household, can't see or touch A's data
select pg_temp.login('22222222-2222-2222-2222-222222222222');
create temp table hb as select public.ensure_household() as id;
select isnt((select id from hb), (select id from ha), 'B gets its own household');
select is((select count(*) from public.households)::int, 1, 'B sees only its household');
select is((select count(*) from public.recipes where household_id = (select id from ha))::int, 0, 'B cannot see A''s recipes');
select is((select count(*) from public.weeks)::int, 0, 'B cannot see A''s weeks');
select is((select count(*) from public.week_days)::int, 0, 'B cannot see A''s days');
select throws_ok($$insert into public.weeks (household_id, week_start, status) values ((select id from ha), '2026-11-23', 'past')$$, '42501', null, 'B cannot write into A''s household');
update public.recipes set name = 'Hacked' where household_id = (select id from ha);
reset role;
select is((select count(*) from public.recipes where name = 'Hacked')::int, 0, 'B''s update of A''s recipes affects nothing');

-- B cannot point its rows at A's ingredients
select pg_temp.login('11111111-1111-1111-1111-111111111111');
create temp table tofu as with i as (insert into public.ingredients (household_id, slug, name, unit, aisle, pack_size, pack_label) values ((select id from ha), 'tofu', 'Tofu', 'g', 'Dairy & eggs', 280, '280g') returning id) select id from i;
reset role;
select pg_temp.login('22222222-2222-2222-2222-222222222222');
insert into public.weeks (household_id, week_start, status) values ((select id from hb), '2026-11-16', 'plan');
select throws_ok($$insert into public.stock_items (week_id, ingredient_id, qty) select w.id, (select id from tofu), 280 from public.weeks w$$,
  'P0001', null, 'B cannot use A''s custom ingredient');
select is((select count(*) from public.ingredients where slug = 'tofu')::int, 0, 'B cannot see A''s custom ingredient');
reset role;

-- A user with no household sees nothing yet
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select is((select count(*) from public.usual_week)::int, 0, 'new user sees no usual week before bootstrap');
reset role;

select * from finish();
rollback;
