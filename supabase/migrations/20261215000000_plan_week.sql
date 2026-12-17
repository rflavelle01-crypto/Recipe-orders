-- ---------------------------------------------------------------------------
-- The plan week (milestone 4): the following week, planned in the Plan tab.
--
-- ensure_plan_week() returns the household's plan week, creating it the first time:
--   * it starts the Monday after the current week, or next Monday when there is no
--     current week yet (a new household plans next week first, as in the prototype);
--   * seven empty days, 2 people each;
--   * regulars at their defaults;
--   * stock-take rows from p_stock: [{ingredient_id, qty, note}], the leftovers the app
--     works out from the week before (empty for the first week).
-- After that the app edits the rows directly; row-level security keeps it to the household.
-- ---------------------------------------------------------------------------

-- Stock-take rows keep the order they were seeded in; rows added by hand follow, oldest first.
alter table public.stock_items add column position int not null default 0;

create function public.ensure_plan_week(p_stock jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_id uuid;
  v_start date;
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;

  select id into v_id from public.weeks where household_id = v_household and status = 'plan';
  if v_id is not null then
    return v_id;
  end if;

  select week_start + 7 into v_start from public.weeks where household_id = v_household and status = 'current';
  if v_start is null then
    v_start := date_trunc('week', now() at time zone 'Europe/London')::date + 7;
  end if;

  insert into public.weeks (household_id, week_start, status)
  values (v_household, v_start, 'plan')
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    -- The other person in the household created it a moment ago.
    select id into v_id from public.weeks where household_id = v_household and status = 'plan';
    if v_id is null then
      raise exception 'could not create the plan week' using errcode = '23505';
    end if;
    return v_id;
  end if;

  insert into public.week_days (week_id, weekday, kind, recipe_id, serves)
  select v_id, d, null, null, 2 from generate_series(0, 6) as d;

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

revoke all on function public.ensure_plan_week(jsonb) from public, anon;
grant execute on function public.ensure_plan_week(jsonb) to authenticated;
