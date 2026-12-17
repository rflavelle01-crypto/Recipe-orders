-- Meal planner: initial schema.
-- Everything is shared per household; row-level security on every table.
-- Spec: docs/design/spec.md section 7.

-- ---------------------------------------------------------------------------
-- Households
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Home',
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members (user_id);

-- Membership check used by every policy. SECURITY DEFINER so policies on
-- household_members itself don't recurse.
create function public.is_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select hid is not null and exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Catalogue and recipes
-- ---------------------------------------------------------------------------

-- household_id null = the shared catalogue; otherwise a household's own item.
create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  slug text not null,
  name text not null check (length(trim(name)) > 0),
  unit text not null default '' check (unit in ('g', 'fillets', 'cloves', 'tins', 'jars', 'sheets', 'pots', '')),
  aisle text not null check (aisle in ('Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard')),
  pack_size numeric not null check (pack_size > 0),
  pack_label text not null,
  unique nulls not distinct (household_id, slug)
);

-- household_id null = a starter recipe, copied into each new household.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  starter_key text,
  name text not null check (length(trim(name)) > 0),
  time_label text not null default '',
  base_servings int not null check (base_servings between 1 and 12),
  source text not null default 'house' check (source in ('house', 'imported', 'cookbook')),
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((household_id is null) = (starter_key is not null))
);
create index recipes_household_idx on public.recipes (household_id);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id),
  qty numeric not null check (qty > 0),
  position int not null,
  unique (recipe_id, ingredient_id)
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);

create table public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position int not null,
  text text not null check (length(trim(text)) > 0)
);
create index recipe_steps_recipe_idx on public.recipe_steps (recipe_id, position);

-- ---------------------------------------------------------------------------
-- Usual week and regulars
-- ---------------------------------------------------------------------------

create table public.usual_week (
  household_id uuid not null references public.households (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0 = Monday
  kind text not null check (kind in ('meal', 'no_meal')),
  recipe_id uuid references public.recipes (id) on delete cascade,
  serves int not null default 2 check (serves between 1 and 8),
  primary key (household_id, weekday),
  check ((kind = 'meal') = (recipe_id is not null))
);

create table public.regulars (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  slug text not null,
  name text not null,
  pack_label text not null,
  default_on boolean not null default false,
  position int not null,
  unique (household_id, slug)
);

-- ---------------------------------------------------------------------------
-- Weeks: one current week, one plan week per household
-- ---------------------------------------------------------------------------

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  status text not null check (status in ('plan', 'current', 'past')),
  plan_step int not null default 0 check (plan_step between 0 and 3),
  plan_step_max int not null default 0 check (plan_step_max between 0 and 3),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (household_id, week_start),
  check (plan_step <= plan_step_max)
);
create unique index weeks_one_plan_idx on public.weeks (household_id) where status = 'plan';
create unique index weeks_one_current_idx on public.weeks (household_id) where status = 'current';

-- No row, or kind null, means nothing planned.
create table public.week_days (
  week_id uuid not null references public.weeks (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  kind text check (kind in ('meal', 'no_meal')),
  recipe_id uuid references public.recipes (id) on delete set null,
  serves int not null default 2 check (serves between 1 and 8),
  updated_at timestamptz not null default now(),
  primary key (week_id, weekday),
  check ((kind = 'meal') = (recipe_id is not null) or kind is null)
);

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id),
  qty numeric not null check (qty > 0),
  note text not null default '',
  status text check (status in ('have', 'gone')),
  added_by_user boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (week_id, ingredient_id)
);

create table public.week_regulars (
  week_id uuid not null references public.weeks (id) on delete cascade,
  regular_id uuid not null references public.regulars (id) on delete cascade,
  "on" boolean not null,
  primary key (week_id, regular_id)
);

-- item_key: 'ing:<ingredient uuid>' or 'reg:<regular uuid>'.
-- updated_at/updated_by let ticks made offline sync and merge later.
create table public.shopping_ticks (
  week_id uuid not null references public.weeks (id) on delete cascade,
  item_key text not null check (item_key ~ '^(ing|reg):[0-9a-f-]{36}$'),
  ticked boolean not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (week_id, item_key)
);

create table public.gap_resolutions (
  week_id uuid not null references public.weeks (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  choice text not null check (choice in ('swapped', 'later', 'without')),
  primary key (week_id, weekday)
);

-- Items marked Buy later, carried into the plan week `week_id`.
create table public.carry_over (
  week_id uuid not null references public.weeks (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id),
  from_week_id uuid references public.weeks (id) on delete set null,
  primary key (week_id, ingredient_id)
);

-- The current week's "missed in shop" set; topped_up_at set when ticked on Home.
create table public.missed_items (
  week_id uuid not null references public.weeks (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id),
  topped_up_at timestamptz,
  primary key (week_id, ingredient_id)
);

-- ---------------------------------------------------------------------------
-- Helpers for policies on child tables
-- ---------------------------------------------------------------------------

create function public.week_household(wid uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select household_id from public.weeks where id = wid; $$;

create function public.recipe_household(rid uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select household_id from public.recipes where id = rid; $$;

-- A recipe is readable if it's a starter (household null) or the household's own.
create function public.can_read_recipe(rid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.recipes r
    where r.id = rid and (r.household_id is null or public.is_member(r.household_id))
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.usual_week enable row level security;
alter table public.regulars enable row level security;
alter table public.weeks enable row level security;
alter table public.week_days enable row level security;
alter table public.stock_items enable row level security;
alter table public.week_regulars enable row level security;
alter table public.shopping_ticks enable row level security;
alter table public.gap_resolutions enable row level security;
alter table public.carry_over enable row level security;
alter table public.missed_items enable row level security;

-- Households: members read and rename; created only through ensure_household().
create policy households_select on public.households for select to authenticated using (public.is_member(id));
create policy households_update on public.households for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

-- Members: you can see who's in your household. Changes go through functions.
create policy members_select on public.household_members for select to authenticated using (public.is_member(household_id));

-- Catalogue: everyone reads the shared items; households manage their own.
create policy ingredients_select on public.ingredients for select to authenticated
  using (household_id is null or public.is_member(household_id));
create policy ingredients_insert on public.ingredients for insert to authenticated with check (public.is_member(household_id));
create policy ingredients_update on public.ingredients for update to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy ingredients_delete on public.ingredients for delete to authenticated using (public.is_member(household_id));

-- Recipes: starters readable by all signed-in users; own recipes fully managed.
create policy recipes_select on public.recipes for select to authenticated
  using (household_id is null or public.is_member(household_id));
create policy recipes_insert on public.recipes for insert to authenticated with check (public.is_member(household_id));
create policy recipes_update on public.recipes for update to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy recipes_delete on public.recipes for delete to authenticated using (public.is_member(household_id));

create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated using (public.can_read_recipe(recipe_id));
create policy recipe_ingredients_write on public.recipe_ingredients for all to authenticated
  using (public.is_member(public.recipe_household(recipe_id)))
  with check (public.is_member(public.recipe_household(recipe_id)));

create policy recipe_steps_select on public.recipe_steps for select to authenticated using (public.can_read_recipe(recipe_id));
create policy recipe_steps_write on public.recipe_steps for all to authenticated
  using (public.is_member(public.recipe_household(recipe_id)))
  with check (public.is_member(public.recipe_household(recipe_id)));

-- Usual week is read-only in v1 (filled by ensure_household).
create policy usual_week_select on public.usual_week for select to authenticated using (public.is_member(household_id));

-- Regulars are fixed in v1 (no custom regulars).
create policy regulars_select on public.regulars for select to authenticated using (public.is_member(household_id));

create policy weeks_all on public.weeks for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Week children: access follows the week's household.
create policy week_days_all on public.week_days for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy stock_items_all on public.stock_items for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy week_regulars_all on public.week_regulars for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy shopping_ticks_all on public.shopping_ticks for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy gap_resolutions_all on public.gap_resolutions for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy carry_over_all on public.carry_over for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));
create policy missed_items_all on public.missed_items for all to authenticated
  using (public.is_member(public.week_household(week_id))) with check (public.is_member(public.week_household(week_id)));

-- Foreign keys from a household's rows must point inside the same household
-- (or at shared catalogue items / starters). Enforced by trigger because RLS
-- doesn't check referenced rows.
create function public.check_same_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
  ref_hid uuid;
begin
  if tg_table_name = 'recipe_ingredients' then
    hid := public.recipe_household(new.recipe_id);
    select household_id into ref_hid from public.ingredients where id = new.ingredient_id;
  elsif tg_table_name in ('stock_items', 'carry_over', 'missed_items') then
    hid := public.week_household(new.week_id);
    select household_id into ref_hid from public.ingredients where id = new.ingredient_id;
  elsif tg_table_name = 'week_days' then
    if new.recipe_id is null then return new; end if;
    hid := public.week_household(new.week_id);
    ref_hid := public.recipe_household(new.recipe_id);
    if ref_hid is null then
      raise exception 'Plan a household recipe, not a starter';
    end if;
  elsif tg_table_name = 'week_regulars' then
    hid := public.week_household(new.week_id);
    select household_id into ref_hid from public.regulars where id = new.regular_id;
    if ref_hid is null then raise exception 'Unknown regular'; end if;
  end if;
  if ref_hid is not null and ref_hid is distinct from hid then
    raise exception 'Cross-household reference on %', tg_table_name;
  end if;
  return new;
end;
$$;

create trigger recipe_ingredients_same_household before insert or update on public.recipe_ingredients
  for each row execute function public.check_same_household();
create trigger stock_items_same_household before insert or update on public.stock_items
  for each row execute function public.check_same_household();
create trigger carry_over_same_household before insert or update on public.carry_over
  for each row execute function public.check_same_household();
create trigger missed_items_same_household before insert or update on public.missed_items
  for each row execute function public.check_same_household();
create trigger week_days_same_household before insert or update on public.week_days
  for each row execute function public.check_same_household();
create trigger week_regulars_same_household before insert or update on public.week_regulars
  for each row execute function public.check_same_household();

-- ---------------------------------------------------------------------------
-- ensure_household(): called after sign-in. Returns the user's household,
-- creating it (with starter recipes, usual week and regulars) on first use.
-- ---------------------------------------------------------------------------

create function public.ensure_household()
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
    insert into public.recipes (id, household_id, starter_key, name, time_label, base_servings, source, source_url)
    select new_id, hid, null, name, time_label, base_servings, source, source_url from src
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

revoke all on function public.ensure_household() from public, anon;
grant execute on function public.ensure_household() to authenticated;

-- Starter usual week and regulars (filled by the starter-content migration).
create table public.starter_usual_week (
  weekday int primary key check (weekday between 0 and 6),
  kind text not null check (kind in ('meal', 'no_meal')),
  starter_key text,
  serves int not null check (serves between 1 and 8)
);
create table public.starter_regulars (
  slug text primary key,
  name text not null,
  pack_label text not null,
  default_on boolean not null,
  position int not null
);
alter table public.starter_usual_week enable row level security;
alter table public.starter_regulars enable row level security;
-- No policies: only ensure_household() (security definer) reads them.
