-- Two logins sharing one planner via an invite link.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'owner@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'partner@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'third@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'shared@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

-- Owner makes a planner and a link
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into t select 'owner_h', public.ensure_household();
insert into t select 'token', token from public.get_invite();
select is((select token from public.get_invite()), (select v from t where k = 'token'), 'the same live link is returned until it is used or reset');
select ok(length((select v from t where k = 'token')) >= 24, 'link token is long and random');
select ok((select expires_at from public.get_invite()) between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute', 'link lasts 7 days');
select is((select count(*) from public.household_invites)::int, 0, 'invites are not readable directly');
reset role;

-- Anyone with the link can see whether it works, nothing more
select set_config('request.jwt.claims', '', true);
set local role anon;
select is((select status from public.invite_status((select v from t where k = 'token'))), 'valid', 'anon sees a valid link');
select is((select status from public.invite_status('nope')), 'invalid', 'unknown token is invalid');
select throws_ok($$select public.accept_invite('x')$$, '42501', null, 'anon cannot accept');
reset role;

-- Partner signs in (gets a starter planner of their own), then joins
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002');
insert into t select 'partner_own', public.ensure_household();
select is((select has_own_planner from public.invite_status((select v from t where k = 'token'))), true, 'join page warns the partner they will leave their own planner');
select is(public.accept_invite((select v from t where k = 'token'))::text, (select v from t where k = 'owner_h'), 'partner joins the owner''s planner');
select is(public.ensure_household()::text, (select v from t where k = 'owner_h'), 'partner now lands in the shared planner');
select is((select count(*) from public.households where id::text = (select v from t where k = 'partner_own'))::int, 0, 'partner''s solo planner is gone');
select is((select count(*) from public.recipes where household_id::text = (select v from t where k = 'owner_h'))::int, 8, 'partner sees the shared recipes');
select is((select count(*) from public.list_members())::int, 2, 'two people share the planner');
select is((select email from public.list_members() where not is_you), 'owner@example.test', 'partner sees who they share with');
select is(public.accept_invite((select v from t where k = 'token'))::text, (select v from t where k = 'owner_h'), 'opening the link again is harmless');
select is((select status from public.invite_status((select v from t where k = 'token'))), 'member', 'join page knows they are already in');
select throws_ok('select * from public.get_invite()', 'P0001', 'not_owner', 'only the owner makes links');
select throws_ok($$select public.remove_member('aaaaaaaa-0000-0000-0000-000000000001')$$, 'P0001', 'not_owner', 'partner cannot remove the owner');
reset role;

-- Both see each other's changes
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.weeks (household_id, week_start, status) select v::uuid, '2026-11-16', 'plan' from t where k = 'owner_h';
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002');
select is((select count(*) from public.weeks)::int, 1, 'partner sees the owner''s plan');
reset role;

-- A third person can't get in: the link is used and the planner is full
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000003');
select is((select status from public.invite_status((select v from t where k = 'token'))), 'used', 'a used link says so');
select throws_ok($$select public.accept_invite((select v from t where k = 'token'))$$, 'P0001', 'invite_used', 'a link works once');
reset role;
select throws_ok($$insert into public.household_members (household_id, user_id) select v::uuid, 'aaaaaaaa-0000-0000-0000-000000000003' from t where k = 'owner_h'$$,
  'P0001', 'planner_full', 'at most two people per planner, whatever the route');
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
select throws_ok('select * from public.get_invite()', 'P0001', 'planner_full', 'no new links while the planner is full');

-- Owner removes the partner; partner loses access
select lives_ok($$select public.remove_member('aaaaaaaa-0000-0000-0000-000000000002')$$, 'owner removes the partner');
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002');
select is((select count(*) from public.weeks)::int, 0, 'removed partner sees nothing of the planner');
reset role;

-- Someone already sharing a planner must leave it first; expired links fail
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into t select 'token2', token from public.reset_invite();
reset role;
update public.household_invites set expires_at = now() - interval '1 minute' where token = (select v from t where k = 'token2');
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000003');
select throws_ok($$select public.accept_invite((select v from t where k = 'token2'))$$, 'P0001', 'invite_expired', 'expired links fail');
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into t select 'token3', token from public.get_invite();
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000004');
insert into t select 'other_h', public.ensure_household();
reset role;
insert into public.household_members (household_id, user_id) select v::uuid, 'aaaaaaaa-0000-0000-0000-000000000003' from t where k = 'other_h';
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000004');
select throws_ok($$select public.accept_invite((select v from t where k = 'token3'))$$, 'P0001', 'already_shared', 'someone sharing another planner must leave it first');
reset role;

-- The invited person can leave; the owner can't
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into t select 'token4', token from public.get_invite();
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002');
select public.accept_invite((select v from t where k = 'token4'));
select lives_ok('select public.leave_household()', 'the invited person can leave');
select is((select count(*) from public.weeks)::int, 0, 'after leaving they see nothing of the planner');
reset role;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001');
select throws_ok('select public.leave_household()', 'P0001', 'owner_cannot_leave', 'the owner can''t leave their own planner');
reset role;

select * from finish();
rollback;
