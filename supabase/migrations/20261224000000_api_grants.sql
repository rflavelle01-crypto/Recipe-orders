-- Table access for the app's API roles.
--
-- The local stack grants these by default, but newer hosted Supabase projects
-- don't expose new tables to the Data API automatically, so every read failed
-- with "permission denied for table". Row-level security still decides which
-- rows each signed-in person can see or change; these grants only let the
-- request reach the policies. anon gets no table access: signed-out screens
-- only call invite_status(), which has its own grant.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Row-level security policies call these helpers as the signed-in person.
-- Hosted projects don't let new functions run by default, so grant them.
grant execute on function public.is_member(uuid), public.my_household(), public.week_household(uuid),
  public.recipe_household(uuid), public.can_read_recipe(uuid) to authenticated;

-- Tables and sequences added by later migrations get the same access.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
