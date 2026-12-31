-- Invite-only sign-up, and a daily limit on what's charged to the Claude account (agreed).

-- People who can make an account without an invite link, e.g. to start a household of their own.
-- Kept by hand in the Supabase dashboard; no policies, so the app can't read or change it.
create table public.allowed_signups (
  email text primary key check (email = lower(trim(email))),
  created_at timestamptz not null default now()
);
alter table public.allowed_signups enable row level security;
revoke all on public.allowed_signups from anon, authenticated;

-- A link lets a few accounts be made, not one: a mistyped address mustn't use it up.
alter table public.household_invites add column signups int not null default 0;

-- Whether a new account is allowed. Counts it against the invite link it came with.
create function public.allow_signup(p_email text, p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.allowed_signups where email = lower(trim(p_email))) then
    return true;
  end if;
  update public.household_invites set signups = signups + 1
   where token = p_token and used_at is null and revoked_at is null and expires_at > now() and signups < 3;
  return found;
end;
$$;

-- Every new account goes through here, whichever way it's asked for. The app sends the link's token
-- with the sign-in request. Work done as the database owner (SQL editor, tests) isn't checked.
create function public.guard_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if session_user <> 'postgres' and not public.allow_signup(new.email, new.raw_user_meta_data ->> 'invite') then
    raise exception 'signup_not_invited';
  end if;
  return new;
end;
$$;
create trigger guard_signup before insert on auth.users for each row execute function public.guard_signup();
revoke all on function public.allow_signup(text, text), public.guard_signup() from public, anon, authenticated;
grant execute on function public.guard_signup() to supabase_auth_admin;

-- What each person has used today. Reached only through take_allowance().
create table public.daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('ideas', 'photo')),
  used int not null default 1,
  primary key (user_id, day, kind)
);
alter table public.daily_usage enable row level security;
revoke all on public.daily_usage from anon, authenticated;

-- Takes one of today's ten. False when they're gone. The Edge Functions ask before calling Claude.
create function public.take_allowance(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  today date := public.plan_today();
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  delete from public.daily_usage where user_id = uid and day < today - 7;
  insert into public.daily_usage as u (user_id, day, kind) values (uid, today, p_kind)
  on conflict (user_id, day, kind) do update set used = u.used + 1 where u.used < 10;
  return found;
end;
$$;
revoke all on function public.take_allowance(text) from public, anon;
grant execute on function public.take_allowance(text) to authenticated;
