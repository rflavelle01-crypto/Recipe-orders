-- Cooked and live stock (milestone 13). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, aud, role) values
  ('cdcdcdcd-0000-0000-0000-000000000001', 'me@example.test', 'authenticated', 'authenticated'),
  ('cdcdcdcd-0000-0000-0000-000000000002', 'other@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select pg_temp.login('cdcdcdcd-0000-0000-0000-000000000001');
insert into t select 'h', public.ensure_household();
insert into t select 'w', public.ensure_plan_week();
update public.week_days set kind = 'meal', serves = 2,
  recipe_id = (select id from public.recipes where household_id = public.my_household() limit 1)
  where week_id = (select v from t where k = 'w')::uuid and weekday = 0;
insert into public.stock_items (week_id, ingredient_id, qty, note, status)
  select (select v from t where k = 'w')::uuid, id, 400, 'Left after Curry', 'have' from public.ingredients limit 1
  on conflict (week_id, ingredient_id) do update set qty = 400;

select lives_ok(format($$update public.week_days set cooked_at = now() where week_id = %L and weekday = 0$$, (select v from t where k = 'w')), 'mark a dinner cooked');
select isnt((select cooked_at from public.week_days where week_id = (select v from t where k = 'w')::uuid and weekday = 0), null, 'it is kept');
select lives_ok(format($$update public.stock_items set qty = 150 where week_id = %L$$, (select v from t where k = 'w')), 'change how much is left');
reset role;

-- Someone else can't mark your dinners.
select pg_temp.login('cdcdcdcd-0000-0000-0000-000000000002');
select public.ensure_household();
update public.week_days set cooked_at = null where week_id = (select v from t where k = 'w')::uuid;
reset role;
select isnt((select cooked_at from public.week_days where week_id = (select v from t where k = 'w')::uuid and weekday = 0), null, 'not by another household');

select * from finish();
rollback;
