-- Changing a shopped day puts the food it no longer uses in Stock. That food is at home, so its row is
-- marked Have even if it wasn't checked yet, and a row marked Gone holds only what came back. Without
-- this, clearing or moving a dinner could put food you've already bought back on the shop.

-- change_finished_day: as before, except for that.
create or replace function public.change_finished_day(p_week uuid, p_index int, p_kind text, p_recipe uuid, p_serves int, p_stock jsonb, p_topup uuid[], p_drop uuid[] default '{}')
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
  v_was_kind text;
  v_was_recipe uuid;
begin
  select week_start + p_index into v_date from public.weeks
   where id = p_week and household_id = v_household and status in ('current', 'past') and p_index between 0 and day_count - 1;
  if v_date is null then
    raise exception 'day not found' using errcode = 'P0002';
  end if;
  if v_date < public.plan_today() then
    raise exception 'a past day can''t be changed' using errcode = '22023';
  end if;

  -- The first change keeps what the day was confirmed with. An empty day that's filled isn't a swap,
  -- and emptying it again (Undo) forgets it.
  insert into public.week_days (week_id, weekday, kind, recipe_id, serves, updated_at)
  values (p_week, p_index, p_kind, p_recipe, p_serves, now())
  on conflict (week_id, weekday) do update
    set kind = excluded.kind, recipe_id = excluded.recipe_id, serves = excluded.serves, updated_at = now(),
        was_kind = case when excluded.kind is null then null else coalesce(public.week_days.was_kind, public.week_days.kind) end,
        was_recipe_id = case when excluded.kind is null then null
                             when public.week_days.was_kind is not null then public.week_days.was_recipe_id
                             else public.week_days.recipe_id end;
  select was_kind, was_recipe_id into v_was_kind, v_was_recipe from public.week_days where week_id = p_week and weekday = p_index;

  select id, week_start into v_plan, v_plan_start from public.weeks where household_id = v_household and status = 'plan';
  if v_plan is not null then
    insert into public.stock_items (week_id, ingredient_id, qty, note, status, position)
    select v_plan, (e ->> 'ingredient_id')::uuid, (e ->> 'qty')::numeric, coalesce(e ->> 'note', ''), 'have', 500
      from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) as x(e)
     where (e ->> 'qty')::numeric > 0
    on conflict (week_id, ingredient_id) do update
      set qty = excluded.qty + case when public.stock_items.status = 'gone' then 0 else public.stock_items.qty end,
          status = 'have', updated_at = now();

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
           bought_kind = p_kind, bought_recipe_id = p_recipe, bought_serves = p_serves,
           was_kind = v_was_kind, was_recipe_id = v_was_recipe, updated_at = now()
     where week_id = v_plan and weekday = v_date - v_plan_start;
  end if;

  -- This day waits for exactly p_topup from now on. An item no day is waiting for goes; one missed
  -- for every dinner (days is null) stays. p_drop is no longer needed: kept for apps not yet refreshed.
  update public.missed_items set days = array_remove(days, p_index) where week_id = p_week and days is not null;
  delete from public.missed_items where week_id = p_week and days = '{}';

  -- Still to buy for this day. Already missed for every dinner: that covers it. Already bought: only
  -- this day needs more.
  select coalesce(max(position), 0) into v_pos from public.missed_items where week_id = p_week;
  insert into public.missed_items as m (week_id, ingredient_id, position, days)
  select p_week, k, v_pos + n, array[p_index] from unnest(coalesce(p_topup, '{}')) with ordinality as x (k, n)
  on conflict (week_id, ingredient_id) do update
    set days = case when m.topped_up_at is not null then array[p_index]
                    when m.days is null then null
                    else array_append(m.days, p_index) end,
        topped_up_at = null;
end;
$$;
