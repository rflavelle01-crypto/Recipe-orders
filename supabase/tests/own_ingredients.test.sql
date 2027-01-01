-- The bigger ingredient list, and a household's own. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role) values
  ('adadadad-0000-0000-0000-000000000001', 'one@example.test', 'authenticated', 'authenticated'),
  ('adadadad-0000-0000-0000-000000000002', 'two@example.test', 'authenticated', 'authenticated');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v uuid);
grant all on t to authenticated;

select pg_temp.login('adadadad-0000-0000-0000-000000000001');
insert into t select 'one', public.ensure_household();
select ok((select count(*) > 400 from public.ingredients), 'everyone has the bigger list');
select is((select unit from public.ingredients where name = 'Double cream'), 'ml', 'cream is in millilitres');
select lives_ok($$insert into public.ingredients (household_id, slug, name, unit, aisle, pack_size, pack_label) values ((select v from t where k = 'one'), 'smoked-tofu', 'Smoked tofu', 'g', 'Meat & fish', 225, '225g')$$, 'you can add your own');
select throws_ok($$insert into public.ingredients (household_id, slug, name, unit, aisle, pack_size, pack_label) values ((select v from t where k = 'one'), 'smoked-tofu', 'Smoked Tofu', 'g', 'Meat & fish', 225, '225g')$$, '23505', null, 'once');
select throws_ok($$insert into public.ingredients (household_id, slug, name, unit, aisle, pack_size, pack_label) values (null, 'mine', 'Mine', 'g', 'Cupboard', 1, '1g')$$, '42501', null, 'not to everyone''s list');
reset role;
select pg_temp.login('adadadad-0000-0000-0000-000000000002');
insert into t select 'two', public.ensure_household();
select is((select count(*)::int from public.ingredients where slug = 'smoked-tofu'), 0, 'another household doesn''t see it');
select throws_ok($$insert into public.ingredients (household_id, slug, name, unit, aisle, pack_size, pack_label) values ((select v from t where k = 'one'), 'x', 'X', 'g', 'Cupboard', 1, '1g')$$, '42501', null, 'or add to it');
reset role;

select * from finish();
rollback;
