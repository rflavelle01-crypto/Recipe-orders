-- ---------------------------------------------------------------------------
-- The current week on Home and Tonight (milestone 6).
--
-- Home and Tonight show the finished week (status current or past) that starts on
-- this Monday. They read it with plain selects under the household's RLS; topping up
-- sets missed_items.topped_up_at, and changing tonight's dinner writes week_days.
--
-- The top-up list keeps the order the items were missed in, so missed_items gets a
-- position, and finish_plan_week records it.
-- ---------------------------------------------------------------------------

alter table public.missed_items add column position int not null default 0;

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

  update public.weeks set status = 'past' where household_id = v_household and status = 'current';
  update public.weeks
     set status = 'current', finished_at = now(), plan_step = 3, plan_step_max = 3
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

-- ---------------------------------------------------------------------------
-- start_current_week(p_monday): choosing tonight's dinner when no finished week starts
-- this Monday (a new household, say). Makes an empty week for p_monday the current week,
-- and the old current week (if any) past. Returns the week's id: the existing one if a
-- finished week already starts that Monday, or null if the plan week does (it has to be
-- finished from the Plan tab).
-- ---------------------------------------------------------------------------

create function public.start_current_week(p_monday date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_week uuid;
  v_status text;
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;
  if extract(isodow from p_monday) <> 1 then
    raise exception 'not a Monday' using errcode = '22023';
  end if;

  select id, status into v_week, v_status from public.weeks where household_id = v_household and week_start = p_monday;
  if v_week is not null then
    return case when v_status = 'plan' then null else v_week end;
  end if;

  update public.weeks set status = 'past' where household_id = v_household and status = 'current' and week_start < p_monday;
  insert into public.weeks (household_id, week_start, status, plan_step, plan_step_max, finished_at)
  values (v_household, p_monday, 'current', 3, 3, now())
  returning id into v_week;
  insert into public.week_days (week_id, weekday, kind, serves)
  select v_week, d, null, 2 from generate_series(0, 6) as d;
  return v_week;
exception when unique_violation then
  -- A newer week is already current (or the other person just did this): use what's there.
  select id into v_week from public.weeks where household_id = v_household and week_start = p_monday and status in ('current', 'past');
  return v_week;
end;
$$;

revoke all on function public.start_current_week(date) from public, anon;
grant execute on function public.start_current_week(date) to authenticated;
