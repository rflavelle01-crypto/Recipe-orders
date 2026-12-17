-- Saving a recipe with its ingredients and steps (milestone 3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'cook@example.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'other@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('bbbbbbbb-0000-0000-0000-000000000001');
insert into t select 'h', public.ensure_household();
insert into t select 'onion', id from public.ingredients where slug = 'onion' and household_id is null;
insert into t select 'lamb', id from public.ingredients where slug = 'lamb' and household_id is null;

-- New recipe
insert into t select 'r', public.save_recipe(jsonb_build_object(
  'name', '  Nan''s beef stew ', 'time_label', '', 'base_servings', 4, 'source', 'house',
  'ingredients', jsonb_build_array(
    jsonb_build_object('ingredient_id', (select v from t where k = 'lamb'), 'qty', 500),
    jsonb_build_object('ingredient_id', (select v from t where k = 'onion'), 'qty', 2)),
  'steps', jsonb_build_array('Brown the lamb.', '  ', 'Simmer for 2 hours.')));
select is((select name from public.recipes where id::text = (select v from t where k = 'r')), 'Nan''s beef stew', 'name is saved trimmed');
select is((select household_id::text from public.recipes where id::text = (select v from t where k = 'r')), (select v from t where k = 'h'), 'saved to my household');
select is((select count(*) from public.recipes where household_id::text = (select v from t where k = 'h'))::int, 9, 'starter 8 plus the new one');
select results_eq(
  $$select name from public.recipes where household_id::text = (select v from t where k = 'h') order by position$$,
  $$values ('Chicken fajitas'), ('Thai green curry'), ('Salmon & potato traybake'), ('Spaghetti bolognese'), ('Veggie bean chilli'), ('Chicken & chorizo pasta'), ('Halloumi wraps'), ('Shepherd''s pie'), ('Nan''s beef stew')$$,
  'starters keep the prototype order and a new recipe goes last');
select is((select count(distinct position) from public.recipes where household_id::text = (select v from t where k = 'h'))::int, 9, 'positions are unique');
select results_eq(
  $$select qty from public.recipe_ingredients where recipe_id::text = (select v from t where k = 'r') order by position$$,
  $$values (500::numeric), (2::numeric)$$, 'ingredients keep their order and amounts');
select results_eq(
  $$select text from public.recipe_steps where recipe_id::text = (select v from t where k = 'r') order by position$$,
  $$values ('Brown the lamb.'), ('Simmer for 2 hours.')$$, 'blank steps are dropped');

-- Edit: replace everything
select is(public.save_recipe(jsonb_build_object(
  'id', (select v from t where k = 'r'), 'name', 'Beef stew', 'base_servings', 2,
  'ingredients', jsonb_build_array(jsonb_build_object('ingredient_id', (select v from t where k = 'onion'), 'qty', 1)),
  'steps', '[]'::jsonb))::text, (select v from t where k = 'r'), 'editing keeps the id');
select is((select base_servings from public.recipes where id::text = (select v from t where k = 'r')), 2, 'makes is updated');
select is((select count(*) from public.recipe_ingredients where recipe_id::text = (select v from t where k = 'r'))::int, 1, 'ingredients replaced');
select is((select count(*) from public.recipe_steps where recipe_id::text = (select v from t where k = 'r'))::int, 0, 'steps replaced');
select is((select time_label from public.recipes where id::text = (select v from t where k = 'r')), '', 'time kept when not sent');

-- Rules
select throws_ok($$select public.save_recipe('{"name":" ","base_servings":2,"ingredients":[{"ingredient_id":"00000000-0000-0000-0000-000000000000","qty":1}]}')$$, '23514', 'name required', 'a name is required');
select throws_ok($$select public.save_recipe('{"name":"Toast","base_servings":2,"ingredients":[]}')$$, '23514', 'at least one ingredient required', 'at least one ingredient');
reset role;

-- Someone else cannot edit it
select pg_temp.login('bbbbbbbb-0000-0000-0000-000000000002');
select public.ensure_household();
select throws_ok(format($$select public.save_recipe('{"id":"%s","name":"Mine now","base_servings":2,"ingredients":[{"ingredient_id":"%s","qty":1}]}')$$,
  (select v from t where k = 'r'), (select v from t where k = 'onion')), 'P0002', 'recipe not found', 'another household cannot edit it');
reset role;

set local role anon;
select throws_ok($$select public.save_recipe('{}')$$, '42501', null, 'signed-out callers cannot save');
reset role;

select * from finish();
rollback;
