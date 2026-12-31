-- Invite-only sign-up and the daily limit. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, aud, role) values
  ('abababab-0000-0000-0000-000000000001', 'owner@example.test', 'authenticated', 'authenticated'),
  ('abababab-0000-0000-0000-000000000002', 'second@example.test', 'authenticated', 'authenticated');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated;

select pg_temp.login('abababab-0000-0000-0000-000000000001');
select public.ensure_household();
insert into t select 'link', token from public.get_invite();
reset role;

-- Who can make an account
select has_trigger('auth', 'users', 'guard_signup', 'every new account is checked');
select is(public.allow_signup('new@example.test', null), false, 'not without an invite');
select is(public.allow_signup('new@example.test', 'nope'), false, 'nor with a made-up one');
insert into public.allowed_signups (email) values ('friend@example.test');
select is(public.allow_signup(' Friend@Example.test', null), true, 'someone on the list can');
select is(public.allow_signup('a@example.test', (select v from t where k = 'link')), true, 'a live link works');
select is(public.allow_signup('b@example.test', (select v from t where k = 'link')), true, 'again, after a mistyped address');
select is(public.allow_signup('c@example.test', (select v from t where k = 'link')), true, 'three times');
select is(public.allow_signup('d@example.test', (select v from t where k = 'link')), false, 'and no more');
update public.household_invites set signups = 0, expires_at = now() - interval '1 minute';
select is(public.allow_signup('e@example.test', (select v from t where k = 'link')), false, 'not once it has expired');
update public.household_invites set expires_at = now() + interval '1 day', used_at = now();
select is(public.allow_signup('e@example.test', (select v from t where k = 'link')), false, 'or been used');

-- The daily limit
select pg_temp.login('abababab-0000-0000-0000-000000000001');
select is((select count(*) from generate_series(1, 10) where public.take_allowance('ideas'))::int, 10, 'ten searches a day');
select is(public.take_allowance('ideas'), false, 'not eleven');
select is(public.take_allowance('photo'), true, 'photos are counted apart');
select throws_ok('select * from public.daily_usage', '42501', null, 'the count can''t be read or changed directly');
select throws_ok('select * from public.allowed_signups', '42501', null, 'nor the list of who can join');
select throws_ok($$select public.allow_signup('x@example.test', null)$$, '42501', null, 'or the check itself');
reset role;
select pg_temp.login('abababab-0000-0000-0000-000000000002');
select is(public.take_allowance('ideas'), true, 'each person has their own');
reset role;
update public.daily_usage set day = day - 1;
select pg_temp.login('abababab-0000-0000-0000-000000000001');
select is(public.take_allowance('ideas'), true, 'and starts again the next day');
reset role;

select * from finish();
rollback;
