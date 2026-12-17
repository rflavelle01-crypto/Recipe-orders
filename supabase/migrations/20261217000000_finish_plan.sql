-- ---------------------------------------------------------------------------
-- Finishing the plan (milestone 5): "Done · set this week".
--
-- finish_plan_week(p_week, p_missed, p_carry, p_stock), in one transaction:
--   * the current week (if any) becomes past, and the plan week becomes current;
--   * p_missed: ingredients missed in the shop, for the new current week's top-up list;
--   * a fresh plan starts for the week after (ensure_plan_week), seeded with p_stock,
--     the leftovers the app works out (spec section 6, "Stock-take seed");
--   * p_carry: "Buy later" ingredients, carried into that fresh plan's list.
-- Returns the fresh plan week's id.
-- ---------------------------------------------------------------------------

create function public.finish_plan_week(p_week uuid, p_missed uuid[], p_carry uuid[], p_stock jsonb)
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

  insert into public.missed_items (week_id, ingredient_id)
  select p_week, k from unnest(coalesce(p_missed, '{}')) as k
  on conflict do nothing;

  v_next := public.ensure_plan_week(p_stock);

  insert into public.carry_over (week_id, ingredient_id, from_week_id)
  select v_next, k, p_week from unnest(coalesce(p_carry, '{}')) as k
  on conflict do nothing;

  return v_next;
end;
$$;

revoke all on function public.finish_plan_week(uuid, uuid[], uuid[], jsonb) from public, anon;
grant execute on function public.finish_plan_week(uuid, uuid[], uuid[], jsonb) to authenticated;
