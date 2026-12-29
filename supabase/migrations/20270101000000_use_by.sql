-- Use it up (milestone 18): an optional use-by date on anything at home, so Home and Shop can
-- suggest a dinner before it goes to waste.
alter table public.stock_items add column use_by date;

-- As before (20261227000000_plan_dates.sql), and p_stock rows may carry a use_by.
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

  insert into public.stock_items (week_id, ingredient_id, qty, note, use_by, position)
  select v_id, (e ->> 'ingredient_id')::uuid, (e ->> 'qty')::numeric, coalesce(e ->> 'note', ''), (e ->> 'use_by')::date, o::int
    from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) with ordinality as x(e, o)
   where (e ->> 'qty')::numeric > 0
  on conflict do nothing;

  return v_id;
end;
$$;
