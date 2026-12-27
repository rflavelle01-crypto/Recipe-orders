-- Hand over the shop (milestone 11): one person plans, the other shops.
--   * "Send to shopper" records who handed the list over, and when;
--   * finishing the shop records who did it, so the planner's Home can say "Shop done".
alter table public.weeks
  add column handed_over_by uuid references auth.users (id) on delete set null,
  add column handed_over_at timestamptz,
  add column shop_done_by uuid references auth.users (id) on delete set null,
  add column shop_done_at timestamptz;

-- p_event: 'handed_over' (clears any earlier "done") or 'shop_done' (only once handed over).
create function public.shop_handover(p_week uuid, p_event text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event not in ('handed_over', 'shop_done') then
    raise exception 'unknown event' using errcode = '22023';
  end if;
  if not exists (select 1 from public.weeks where id = p_week and household_id = public.my_household() and status = 'plan') then
    raise exception 'no such plan' using errcode = 'P0002';
  end if;
  if p_event = 'handed_over' then
    update public.weeks set handed_over_by = auth.uid(), handed_over_at = clock_timestamp(), shop_done_by = null, shop_done_at = null where id = p_week;
  else
    update public.weeks set shop_done_by = auth.uid(), shop_done_at = clock_timestamp() where id = p_week and handed_over_at is not null;
  end if;
end $$;

revoke all on function public.shop_handover(uuid, text) from public, anon;
grant execute on function public.shop_handover(uuid, text) to authenticated;
