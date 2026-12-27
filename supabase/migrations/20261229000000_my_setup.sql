-- My setup (milestone 12): household items (the regulars) and the usual week can be changed.
--   * household items: add your own, rename, set the quantity, choose which are ticked by default, delete;
--   * usual week: set or clear each weekday's dinner.
drop policy if exists regulars_select on public.regulars;
create policy regulars_all on public.regulars for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

drop policy if exists usual_week_select on public.usual_week;
create policy usual_week_all on public.usual_week for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

-- A usual dinner must be one of the household's own recipes.
create function public.usual_week_same_household() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recipe_id is not null and not exists (select 1 from public.recipes where id = new.recipe_id and household_id = new.household_id) then
    raise exception 'recipe from another household' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger usual_week_same_household before insert or update on public.usual_week
  for each row execute function public.usual_week_same_household();

-- A new household item is ticked on the plan being made, if it's ticked by default.
create function public.regular_added() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.week_regulars (week_id, regular_id, "on")
  select id, new.id, new.default_on from public.weeks where household_id = new.household_id and status = 'plan'
  on conflict do nothing;
  return new;
end $$;
create trigger regular_added after insert on public.regulars
  for each row execute function public.regular_added();
