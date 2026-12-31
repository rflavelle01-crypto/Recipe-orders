-- Favourite and Not again on a recipe. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'rates@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'other@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('eeeeeeee-0000-0000-0000-000000000001');
select public.ensure_household();
insert into t select 'r', id from public.recipes where household_id = public.my_household() and name = 'Chicken fajitas';
insert into t select 'onion', id from public.ingredients where slug = 'onion' and household_id is null;
select is((select rating from public.recipes where id::text = (select v from t where k = 'r')), null, 'not rated to start with');
select lives_ok($$update public.recipes set rating = 'favourite' where id::text = (select v from t where k = 'r')$$, 'a member can rate');
select throws_ok($$update public.recipes set rating = 'five' where id::text = (select v from t where k = 'r')$$, '23514', null, 'only the two ratings');
select lives_ok(format($$select public.save_recipe('{"id":"%s","name":"Fajitas","base_servings":2,"ingredients":[{"ingredient_id":"%s","qty":1}]}')$$,
  (select v from t where k = 'r'), (select v from t where k = 'onion')), 'the recipe can be edited');
select is((select rating from public.recipes where id::text = (select v from t where k = 'r')), 'favourite', 'editing keeps the rating');
reset role;

select pg_temp.login('eeeeeeee-0000-0000-0000-000000000002');
select public.ensure_household();
update public.recipes set rating = 'not_again' where id::text = (select v from t where k = 'r');
reset role;
select is((select rating from public.recipes where id::text = (select v from t where k = 'r')), 'favourite', 'another household cannot rate it');
update public.recipes set rating = null where id::text = (select v from t where k = 'r');
select is((select rating from public.recipes where id::text = (select v from t where k = 'r')), null, 'a rating can be cleared');

select * from finish();
rollback;
