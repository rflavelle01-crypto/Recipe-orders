-- ---------------------------------------------------------------------------
-- Plan any dates (milestone 10).
--
-- A plan was a Monday-to-Sunday week. Now it's a run of 1 to 21 days from any date, today
-- or later: `weeks.week_start` is its first day and `day_count` its length. `week_days.weekday`
-- and `gap_resolutions.weekday` are the day's index from week_start (0 = the first day).
--
-- Finished plans (status current, or past for older ones) can overlap. For any date, the plan
-- finished most recently that covers it decides the dinner: Home, Tonight and new plans read
-- it that way (calendar_day).
--
-- A plan day that an earlier, finished plan already shopped keeps what was bought in
-- bought_kind / bought_recipe_id / bought_serves. The app buys only what a changed day needs
-- beyond that, and flags what was bought and is now not used.
-- ---------------------------------------------------------------------------

alter table public.weeks drop constraint weeks_week_start_check;
alter table public.weeks drop constraint weeks_household_id_week_start_key;
drop index public.weeks_one_current_idx;
alter table public.weeks add column day_count int not null default 7 check (day_count between 1 and 21);
alter table public.weeks add column week_end date generated always as (week_start + day_count - 1) stored;
create index weeks_dates_idx on public.weeks (household_id, week_start, week_end);

alter table public.week_days drop constraint week_days_weekday_check;
alter table public.week_days add constraint week_days_weekday_check check (weekday between 0 and 20);
alter table public.gap_resolutions drop constraint gap_resolutions_weekday_check;
alter table public.gap_resolutions add constraint gap_resolutions_weekday_check check (weekday between 0 and 20);

alter table public.week_days
  add column bought_kind text check (bought_kind in ('meal', 'no_meal')),
  add column bought_recipe_id uuid references public.recipes (id) on delete set null,
  add column bought_serves int check (bought_serves between 1 and 8);

comment on column public.week_days.weekday is 'Day index from weeks.week_start (0 = first day).';
comment on column public.week_days.bought_kind is 'What an earlier finished plan shopped for this date, if any.';

-- Today, in the household's timezone (Europe/London for now).
create function public.plan_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Europe/London')::date $$;

-- The dinner set for a date: the plan finished most recently that covers it. No row: nothing set.
create function public.calendar_day(p_household uuid, p_date date)
returns table (week_id uuid, weekday int, kind text, recipe_id uuid, serves int)
language sql
stable
security invoker
set search_path = ''
as $$
  select w.id, d.weekday, d.kind, d.recipe_id, d.serves
    from public.weeks w
    join public.week_days d on d.week_id = w.id and d.weekday = p_date - w.week_start
   where w.household_id = p_household
     and w.status in ('current', 'past')
     and p_date between w.week_start and w.week_end
   order by w.finished_at desc nulls last, w.created_at desc
   limit 1
$$;

-- Rebuilds a plan's days for new dates. Days on dates the plan already had keep their choices;
-- new dates take what a finished plan set for them (as bought), or start empty for 2.
create function public.fill_plan_days(p_week uuid, p_start date, p_count int, p_old_start date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid;
  v_days jsonb;
  v_fixes jsonb;
  v_shift int := p_start - coalesce(p_old_start, p_start);
begin
  select household_id into v_household from public.weeks where id = p_week;
  select coalesce(jsonb_agg(to_jsonb(d)), '[]') into v_days from public.week_days d where week_id = p_week;
  select coalesce(jsonb_agg(to_jsonb(g)), '[]') into v_fixes from public.gap_resolutions g where week_id = p_week;
  delete from public.week_days where week_id = p_week;
  delete from public.gap_resolutions where week_id = p_week;

  insert into public.week_days (week_id, weekday, kind, recipe_id, serves, bought_kind, bought_recipe_id, bought_serves)
  select p_week, n.i,
         case when o.weekday is not null then o.kind else c.kind end,
         case when o.weekday is not null then o.recipe_id else c.recipe_id end,
         coalesce(case when o.weekday is not null then o.serves else c.serves end, 2),
         case when o.weekday is not null then o.bought_kind else c.kind end,
         case when o.weekday is not null then o.bought_recipe_id else c.recipe_id end,
         case when o.weekday is not null then o.bought_serves when c.kind is not null then c.serves end
    from generate_series(0, p_count - 1) as n(i)
    left join jsonb_to_recordset(v_days) as o(weekday int, kind text, recipe_id uuid, serves int, bought_kind text, bought_recipe_id uuid, bought_serves int)
      on o.weekday = n.i + v_shift
    left join lateral public.calendar_day(v_household, p_start + n.i) as c on o.weekday is null;

  insert into public.gap_resolutions (week_id, weekday, choice)
  select p_week, f.weekday - v_shift, f.choice
    from jsonb_to_recordset(v_fixes) as f(weekday int, choice text)
   where f.weekday - v_shift between 0 and p_count - 1;
end;
$$;

-- ensure_plan_week: the plan in progress, created the first time it's asked for. It starts the
-- day after the last finished plan ends, or today if that's sooner, and runs as long as the last
-- finished plan (7 days at first).
create or replace function public.ensure_plan_week(p_stock jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_id uuid;
  v_start date;
  v_count int;
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;

  select id into v_id from public.weeks where household_id = v_household and status = 'plan';
  if v_id is not null then
    return v_id;
  end if;

  select greatest(public.plan_today(), max(week_end) + 1) into v_start
    from public.weeks where household_id = v_household and status in ('current', 'past');
  v_start := coalesce(v_start, public.plan_today());
  select day_count into v_count from public.weeks
   where household_id = v_household and status in ('current', 'past') and day_count > 1
   order by finished_at desc nulls last limit 1;

  insert into public.weeks (household_id, week_start, day_count, status)
  values (v_household, v_start, coalesce(v_count, 7), 'plan')
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    -- The other person in the household created it a moment ago.
    select id into v_id from public.weeks where household_id = v_household and status = 'plan';
    if v_id is null then
      raise exception 'could not create the plan' using errcode = '23505';
    end if;
    return v_id;
  end if;

  perform public.fill_plan_days(v_id, v_start, coalesce(v_count, 7), null);

  insert into public.week_regulars (week_id, regular_id, "on")
  select v_id, id, default_on from public.regulars where household_id = v_household;

  insert into public.stock_items (week_id, ingredient_id, qty, note, position)
  select v_id, (e ->> 'ingredient_id')::uuid, (e ->> 'qty')::numeric, coalesce(e ->> 'note', ''), o::int
    from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) with ordinality as x(e, o)
   where (e ->> 'qty')::numeric > 0
  on conflict do nothing;

  return v_id;
end;
$$;

-- set_plan_dates: the Days step's dates. From today, 1 to 21 days.
create function public.set_plan_dates(p_week uuid, p_start date, p_count int)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old date;
begin
  select week_start into v_old from public.weeks
   where id = p_week and household_id = public.my_household() and status = 'plan'
   for update;
  if v_old is null then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  if p_start < public.plan_today() then
    raise exception 'a plan can''t start in the past' using errcode = '22023';
  end if;
  if p_count not between 1 and 21 then
    raise exception 'a plan runs 1 to 21 days' using errcode = '22023';
  end if;
  update public.weeks set week_start = p_start, day_count = p_count where id = p_week;
  perform public.fill_plan_days(p_week, p_start, p_count, v_old);
end;
$$;

-- finish_plan_week: as before, except finished plans can overlap, so no other plan becomes past.
create or replace function public.finish_plan_week(p_week uuid, p_missed uuid[], p_carry uuid[], p_stock jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_next uuid;
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;
  if not exists (select 1 from public.weeks where id = p_week and household_id = v_household and status = 'plan') then
    -- Already finished (by the other person, say), or not this household's plan.
    raise exception 'plan week not found' using errcode = 'P0002';
  end if;

  update public.weeks
     set status = 'current', finished_at = clock_timestamp(), plan_step = 3, plan_step_max = 3
   where id = p_week;

  insert into public.missed_items (week_id, ingredient_id, position)
  select p_week, k, n from unnest(coalesce(p_missed, '{}')) with ordinality as m (k, n)
  on conflict do nothing;

  v_next := public.ensure_plan_week(p_stock);

  insert into public.carry_over (week_id, ingredient_id, from_week_id)
  select v_next, k, p_week from unnest(coalesce(p_carry, '{}')) as k
  on conflict do nothing;

  return v_next;
end;
$$;

-- start_today(p_date): choosing tonight's dinner when no finished plan covers today. Returns the
-- finished plan that covers p_date if there is one; null if the plan in progress covers it (it's
-- finished from the Plan tab); otherwise a new finished one-day plan for p_date.
create function public.start_today(p_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_week uuid;
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;
  select week_id into v_week from public.calendar_day(v_household, p_date);
  if v_week is not null then
    return v_week;
  end if;
  if exists (select 1 from public.weeks where household_id = v_household and status = 'plan' and p_date between week_start and week_end) then
    return null;
  end if;
  insert into public.weeks (household_id, week_start, day_count, status, plan_step, plan_step_max, finished_at)
  values (v_household, p_date, 1, 'current', 3, 3, clock_timestamp())
  returning id into v_week;
  insert into public.week_days (week_id, weekday, kind, serves) values (v_week, 0, null, 2);
  return v_week;
end;
$$;

drop function public.start_current_week(date);

-- change_finished_day: Home or Tonight changes a day of a finished plan (today or later).
--   * p_stock: [{ingredient_id, qty, note}] changes to the next stock take: positive adds
--     (marked Have), negative takes away (worked out by the app, spec section 6);
--   * p_topup: ingredients the new dinner still needs, for Home's top-up list;
--   * a plan in progress covering the same date follows the change;
--   * p_drop: top-up items to take off again (Undo).
create function public.change_finished_day(p_week uuid, p_index int, p_kind text, p_recipe uuid, p_serves int, p_stock jsonb, p_topup uuid[], p_drop uuid[] default '{}')
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_date date;
  v_plan uuid;
  v_plan_start date;
  v_pos int;
begin
  select week_start + p_index into v_date from public.weeks
   where id = p_week and household_id = v_household and status in ('current', 'past') and p_index between 0 and day_count - 1;
  if v_date is null then
    raise exception 'day not found' using errcode = 'P0002';
  end if;
  if v_date < public.plan_today() then
    raise exception 'a past day can''t be changed' using errcode = '22023';
  end if;

  insert into public.week_days (week_id, weekday, kind, recipe_id, serves, updated_at)
  values (p_week, p_index, p_kind, p_recipe, p_serves, now())
  on conflict (week_id, weekday) do update
    set kind = excluded.kind, recipe_id = excluded.recipe_id, serves = excluded.serves, updated_at = now();

  select id, week_start into v_plan, v_plan_start from public.weeks where household_id = v_household and status = 'plan';
  if v_plan is not null then
    insert into public.stock_items (week_id, ingredient_id, qty, note, status, position)
    select v_plan, (e ->> 'ingredient_id')::uuid, (e ->> 'qty')::numeric, coalesce(e ->> 'note', ''), 'have', 500
      from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) as x(e)
     where (e ->> 'qty')::numeric > 0
    on conflict (week_id, ingredient_id) do update
      set qty = public.stock_items.qty + excluded.qty, updated_at = now();

    update public.stock_items s set qty = s.qty + (e ->> 'qty')::numeric, updated_at = now()
      from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) as x(e)
     where s.week_id = v_plan and s.ingredient_id = (e ->> 'ingredient_id')::uuid and (e ->> 'qty')::numeric < 0
       and s.qty + (e ->> 'qty')::numeric > 0;
    delete from public.stock_items s
     using jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) as x(e)
     where s.week_id = v_plan and s.ingredient_id = (e ->> 'ingredient_id')::uuid and (e ->> 'qty')::numeric < 0
       and s.qty + (e ->> 'qty')::numeric <= 0;

    update public.week_days
       set kind = p_kind, recipe_id = p_recipe, serves = p_serves,
           bought_kind = p_kind, bought_recipe_id = p_recipe, bought_serves = p_serves, updated_at = now()
     where week_id = v_plan and weekday = v_date - v_plan_start;
  end if;

  delete from public.missed_items where week_id = p_week and ingredient_id = any (coalesce(p_drop, '{}'));
  select coalesce(max(position), 0) into v_pos from public.missed_items where week_id = p_week;
  insert into public.missed_items (week_id, ingredient_id, position)
  select p_week, k, v_pos + n from unnest(coalesce(p_topup, '{}')) with ordinality as m (k, n)
  on conflict (week_id, ingredient_id) do update set topped_up_at = null;
end;
$$;

revoke all on function public.plan_today(), public.calendar_day(uuid, date), public.fill_plan_days(uuid, date, int, date),
  public.set_plan_dates(uuid, date, int), public.start_today(date),
  public.change_finished_day(uuid, int, text, uuid, int, jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.plan_today(), public.calendar_day(uuid, date), public.fill_plan_days(uuid, date, int, date),
  public.set_plan_dates(uuid, date, int), public.start_today(date),
  public.change_finished_day(uuid, int, text, uuid, int, jsonb, uuid[], uuid[]) to authenticated;
