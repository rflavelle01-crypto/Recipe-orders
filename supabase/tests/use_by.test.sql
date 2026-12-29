-- Use-by dates on stock (milestone 18). Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, aud, role) values
  ('dddddddd-0000-0000-0000-000000000018', 'useitup@example.test', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-0000-0000-000000000018', 'role', 'authenticated')::text, true);
set local role authenticated;
select public.ensure_household();
create temp table t as
  select public.ensure_plan_week(jsonb_build_array(
    jsonb_build_object('ingredient_id', (select id from public.ingredients where slug = 'halloumi' and household_id is null), 'qty', 225, 'note', 'x', 'use_by', '2027-01-05'),
    jsonb_build_object('ingredient_id', (select id from public.ingredients where slug = 'spinach' and household_id is null), 'qty', 100, 'note', 'y')
  )) as w;

select is((select count(*)::int from public.stock_items where week_id = (select w from t)), 2, 'both rows are seeded');
select is((select use_by from public.stock_items where week_id = (select w from t) and note = 'x'), '2027-01-05'::date, 'a use-by date is kept');
select is((select use_by from public.stock_items where week_id = (select w from t) and note = 'y'), null, 'it is optional');
update public.stock_items set use_by = '2027-01-03' where week_id = (select w from t) and note = 'y';
select is((select use_by from public.stock_items where week_id = (select w from t) and note = 'y'), '2027-01-03'::date, 'a member can set one');

select * from finish();
rollback;
