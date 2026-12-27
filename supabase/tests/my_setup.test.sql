-- My setup (milestone 12). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role) values
  ('abababab-0000-0000-0000-000000000001', 'me@example.test', 'authenticated', 'authenticated'),
  ('abababab-0000-0000-0000-000000000002', 'other@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('abababab-0000-0000-0000-000000000002');
insert into t select 'other_h', public.ensure_household();
insert into t select 'other_recipe', id from public.recipes where household_id = public.my_household() limit 1;
reset role;

select pg_temp.login('abababab-0000-0000-0000-000000000001');
insert into t select 'h', public.ensure_household();
insert into t select 'w', public.ensure_plan_week();

-- Household items
select lives_ok($$insert into public.regulars (household_id, slug, name, pack_label, default_on, position)
  values (public.my_household(), 'own-coffee', 'Coffee', '1 jar', true, 99)$$, 'add your own household item');
select is((select "on" from public.week_regulars wr join public.regulars r on r.id = wr.regular_id where r.slug = 'own-coffee'), true, 'it goes on the plan being made, ticked by default');
select lives_ok($$update public.regulars set pack_label = '2 jars', default_on = false where slug = 'own-coffee' and household_id = public.my_household()$$, 'change its quantity and default');
select lives_ok($$delete from public.regulars where slug = 'own-coffee' and household_id = public.my_household()$$, 'delete it');
select throws_ok(format($$insert into public.regulars (household_id, slug, name, pack_label, position) values (%L, 'x', 'X', '1', 1)$$, (select v from t where k = 'other_h')),
  '42501', null, 'not in another household');

-- Usual week
select lives_ok($$delete from public.usual_week where household_id = public.my_household() and weekday = 0$$, 'clear a usual day');
select lives_ok($$insert into public.usual_week (household_id, weekday, kind, serves) values (public.my_household(), 0, 'no_meal', 2)$$, 'set a usual day');
select throws_ok(format($$update public.usual_week set kind = 'meal', recipe_id = %L where household_id = public.my_household() and weekday = 0$$, (select v from t where k = 'other_recipe')),
  '42501', null, 'only your own recipes');
reset role;

select * from finish();
rollback;
