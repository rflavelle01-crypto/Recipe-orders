-- Recipes keep an order: starters in the prototype's order, new recipes last.

alter table public.recipes add column position int;

update public.recipes r
   set position = o.n
  from unnest(array['fajitas','thai','salmon','bolognese','chilli','chorizo','halloumi','shepherds']) with ordinality as o(k, n)
 where r.household_id is null and r.starter_key = o.k;

-- New recipes go to the end of their household's list.
create function public.recipes_set_position()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.position is null then
    select coalesce(max(position), 0) + 1 into new.position
      from public.recipes
     where household_id is not distinct from new.household_id;
  end if;
  return new;
end;
$$;

create trigger recipes_set_position before insert on public.recipes
  for each row execute function public.recipes_set_position();

-- Households made before this migration: number their recipes by name.
update public.recipes r
   set position = s.n
  from (select id, row_number() over (partition by household_id order by created_at, name) as n
          from public.recipes where household_id is not null) s
 where r.id = s.id;

alter table public.recipes alter column position set not null;

-- ensure_household now copies each starter's position.
create or replace function public.ensure_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  select household_id into hid from public.household_members where user_id = uid order by created_at limit 1;
  if hid is not null then
    return hid;
  end if;

  insert into public.households default values returning id into hid;
  insert into public.household_members (household_id, user_id, role) values (hid, uid, 'owner');

  -- Copy starter recipes, remembering old → new ids.
  drop table if exists pg_temp._recipe_map;
  create temporary table _recipe_map (old_id uuid, new_id uuid) on commit drop;
  with src as (
    select r.*, gen_random_uuid() as new_id from public.recipes r where r.household_id is null
  ), ins as (
    insert into public.recipes (id, household_id, starter_key, name, time_label, base_servings, source, source_url, position)
    select new_id, hid, null, name, time_label, base_servings, source, source_url, position from src
    returning id
  )
  insert into _recipe_map select id, new_id from src;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, qty, position)
  select m.new_id, ri.ingredient_id, ri.qty, ri.position
  from public.recipe_ingredients ri join _recipe_map m on m.old_id = ri.recipe_id;

  insert into public.recipe_steps (recipe_id, position, text)
  select m.new_id, rs.position, rs.text
  from public.recipe_steps rs join _recipe_map m on m.old_id = rs.recipe_id;

  insert into public.usual_week (household_id, weekday, kind, recipe_id, serves)
  select hid, s.weekday, s.kind, m.new_id, s.serves
  from public.starter_usual_week s
  left join public.recipes r on r.household_id is null and r.starter_key = s.starter_key
  left join _recipe_map m on m.old_id = r.id;

  insert into public.regulars (household_id, slug, name, pack_label, default_on, position)
  select hid, slug, name, pack_label, default_on, position from public.starter_regulars;

  return hid;
end;
$$;
