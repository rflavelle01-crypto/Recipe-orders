-- Milestone 3: save a recipe with its ingredients and steps in one transaction.
-- SECURITY INVOKER: row-level security decides what the caller may write.
--
-- p_recipe: { id?: uuid, name, time_label, base_servings, source?, source_url?,
--             ingredients: [{ ingredient_id, qty }], steps: [text] }
-- Returns the recipe id.

create function public.save_recipe(p_recipe jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household();
  v_id uuid := nullif(p_recipe ->> 'id', '')::uuid;
  v_ings jsonb := coalesce(p_recipe -> 'ingredients', '[]'::jsonb);
  v_steps jsonb := coalesce(p_recipe -> 'steps', '[]'::jsonb);
begin
  if v_household is null then
    raise exception 'not in a household' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_recipe ->> 'name', ''))) = 0 then
    raise exception 'name required' using errcode = '23514';
  end if;
  if jsonb_array_length(v_ings) = 0 then
    raise exception 'at least one ingredient required' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.recipes (household_id, name, time_label, base_servings, source, source_url)
    values (
      v_household,
      trim(p_recipe ->> 'name'),
      coalesce(p_recipe ->> 'time_label', ''),
      (p_recipe ->> 'base_servings')::int,
      coalesce(p_recipe ->> 'source', 'house'),
      p_recipe ->> 'source_url'
    )
    returning id into v_id;
  else
    update public.recipes
       set name = trim(p_recipe ->> 'name'),
           time_label = coalesce(p_recipe ->> 'time_label', time_label),
           base_servings = (p_recipe ->> 'base_servings')::int,
           updated_at = now()
     where id = v_id and household_id = v_household;
    if not found then
      raise exception 'recipe not found' using errcode = 'P0002';
    end if;
    delete from public.recipe_ingredients where recipe_id = v_id;
    delete from public.recipe_steps where recipe_id = v_id;
  end if;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, qty, position)
  select v_id, (e ->> 'ingredient_id')::uuid, (e ->> 'qty')::numeric, (o - 1)::int
    from jsonb_array_elements(v_ings) with ordinality as t(e, o);

  insert into public.recipe_steps (recipe_id, position, text)
  select v_id, (o - 1)::int, trim(s)
    from jsonb_array_elements_text(v_steps) with ordinality as t(s, o)
   where length(trim(s)) > 0;

  return v_id;
end;
$$;

revoke all on function public.save_recipe(jsonb) from public, anon;
grant execute on function public.save_recipe(jsonb) to authenticated;
