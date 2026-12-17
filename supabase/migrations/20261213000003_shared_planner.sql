-- Shared planner: two logins, one household, joined by a link.
-- The owner shares a single-use invite link (7 days). The invitee opens it,
-- signs in and joins. The owner can remove the other person; they can leave.

-- At most two people per planner.
create function public.enforce_member_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.households where id = new.household_id for update;
  if (select count(*) from public.household_members where household_id = new.household_id) >= 2 then
    raise exception 'planner_full';
  end if;
  return new;
end;
$$;

create trigger household_members_cap before insert on public.household_members
  for each row execute function public.enforce_member_cap();

create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  token text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
create index household_invites_household_idx on public.household_invites (household_id);
create unique index household_invites_one_active_idx on public.household_invites (household_id)
  where used_at is null and revoked_at is null;

-- No policies: invites are only reached through the functions below.
alter table public.household_invites enable row level security;

create function public.my_household()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid()) order by created_at limit 1;
$$;

create function public.new_invite_token()
returns text
language sql
volatile
set search_path = ''
as $$ select translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'); $$;

-- The owner's current link, made if there isn't a live one.
create function public.get_invite()
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := public.my_household();
begin
  if hid is null or not exists (
    select 1 from public.household_members m where m.household_id = hid and m.user_id = (select auth.uid()) and m.role = 'owner'
  ) then
    raise exception 'not_owner';
  end if;
  if (select count(*) from public.household_members m where m.household_id = hid) >= 2 then
    raise exception 'planner_full';
  end if;
  -- An expired link is retired so a fresh one can take its place.
  update public.household_invites i set revoked_at = now()
    where i.household_id = hid and i.used_at is null and i.revoked_at is null and i.expires_at <= now();
  if not exists (select 1 from public.household_invites i where i.household_id = hid and i.used_at is null and i.revoked_at is null) then
    insert into public.household_invites (household_id, token, created_by) values (hid, public.new_invite_token(), (select auth.uid()));
  end if;
  return query
    select i.token, i.expires_at from public.household_invites i
    where i.household_id = hid and i.used_at is null and i.revoked_at is null;
end;
$$;

-- Make a new link; the old one stops working.
create function public.reset_invite()
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := public.my_household();
begin
  if hid is null or not exists (
    select 1 from public.household_members m where m.household_id = hid and m.user_id = (select auth.uid()) and m.role = 'owner'
  ) then
    raise exception 'not_owner';
  end if;
  update public.household_invites i set revoked_at = now()
    where i.household_id = hid and i.used_at is null and i.revoked_at is null;
  return query select * from public.get_invite();
end;
$$;

-- What the join page shows. Safe for anyone holding the link: reveals no data.
-- status: valid | expired | used | full | invalid | member
-- has_own_planner: the caller would leave a planner of their own by joining.
create function public.invite_status(p_token text)
returns table (status text, has_own_planner boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  inv public.household_invites;
  uid uuid := (select auth.uid());
  mine uuid := public.my_household();
begin
  select * into inv from public.household_invites where token = p_token;
  if inv.id is null or inv.revoked_at is not null then
    return query select 'invalid'::text, false;
    return;
  end if;
  if uid is not null and mine = inv.household_id then
    return query select 'member'::text, false;
    return;
  end if;
  return query select
    case
      when inv.used_at is not null then 'used'
      when inv.expires_at <= now() then 'expired'
      when (select count(*) from public.household_members m where m.household_id = inv.household_id) >= 2 then 'full'
      else 'valid'
    end,
    mine is not null;
end;
$$;

-- Join the planner. A planner of your own is deleted if you're its only
-- member; if you already share one, leave it first.
create function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.household_invites;
  mine uuid;
begin
  if uid is null then
    raise exception 'not_signed_in';
  end if;
  select * into inv from public.household_invites where token = p_token for update;
  if inv.id is null or inv.revoked_at is not null then raise exception 'invite_invalid'; end if;
  if exists (select 1 from public.household_members where household_id = inv.household_id and user_id = uid) then
    return inv.household_id;
  end if;
  if inv.used_at is not null then raise exception 'invite_used'; end if;
  if inv.expires_at <= now() then raise exception 'invite_expired'; end if;

  for mine in select household_id from public.household_members where user_id = uid loop
    if (select count(*) from public.household_members where household_id = mine) > 1 then
      raise exception 'already_shared';
    end if;
    delete from public.households where id = mine;
  end loop;

  insert into public.household_members (household_id, user_id, role) values (inv.household_id, uid, 'member');
  update public.household_invites set used_by = uid, used_at = now() where id = inv.id;
  return inv.household_id;
end;
$$;

-- Who shares this planner. Email is shown to the other member only.
create function public.list_members()
returns table (user_id uuid, email text, role text, is_you boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.user_id = (select auth.uid())
  from public.household_members m
  join auth.users u on u.id = m.user_id
  where m.household_id = public.my_household()
  order by m.role = 'owner' desc, m.created_at;
$$;

-- Owner removes the other person.
create function public.remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := public.my_household();
begin
  if not exists (select 1 from public.household_members where household_id = hid and user_id = (select auth.uid()) and role = 'owner') then
    raise exception 'not_owner';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'cannot_remove_self';
  end if;
  delete from public.household_members where household_id = hid and user_id = p_user;
end;
$$;

-- The invited person leaves. The owner can't leave their own planner.
create function public.leave_household()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := public.my_household();
begin
  if exists (select 1 from public.household_members where household_id = hid and user_id = (select auth.uid()) and role = 'owner') then
    raise exception 'owner_cannot_leave';
  end if;
  delete from public.household_members where household_id = hid and user_id = (select auth.uid());
end;
$$;

revoke all on function public.get_invite(), public.reset_invite(), public.accept_invite(text), public.list_members(),
  public.remove_member(uuid), public.leave_household(), public.my_household(), public.new_invite_token() from public, anon;
grant execute on function public.get_invite(), public.reset_invite(), public.accept_invite(text), public.list_members(),
  public.remove_member(uuid), public.leave_household() to authenticated;
revoke all on function public.invite_status(text) from public;
grant execute on function public.invite_status(text) to anon, authenticated;
