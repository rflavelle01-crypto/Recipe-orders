import { useSession } from '@/auth/session';
import {
  addDays,
  cleanSteps,
  emptyDays,
  emptyWeek,
  fromISODate,
  NO_MEAL,
  todayIn,
  toISODate,
  type Aisle,
  type Answers,
  type Catalogue,
  type Day,
  type Draft,
  type ImportFailure,
  type RawRecipe,
  type PlanStep,
  type Rating, Recipe,
  type RecipeSource,
  type CatalogueItem,
  slugOf,
  type StockSeed,
  type Ticks,
  type Unit,
} from '@/domain';
import { supabase } from '@/lib/supabase';

import { IdeasError, ImportError, type Backend, type ConfirmedDay, type CurrentData, type Feature, type Idea, type IdeasFailure, type PlanData } from './backend';

type IngredientRow = { id: string; name: string; unit: Unit; aisle: Aisle; pack_size: number; pack_label: string };
type RecipeRow = {
  id: string;
  name: string;
  time_label: string;
  base_servings: number;
  source: RecipeSource;
  rating: Rating | null;
  recipe_ingredients: { ingredient_id: string; qty: number; position: number }[];
  recipe_steps: { position: number; text: string }[];
};

type DayRow = {
  weekday: number;
  kind: 'meal' | 'no_meal' | null;
  recipe_id: string | null;
  serves: number;
  bought_kind?: 'meal' | 'no_meal' | null;
  bought_recipe_id?: string | null;
  bought_serves?: number | null;
  was_kind?: 'meal' | 'no_meal' | null;
  was_recipe_id?: string | null;
  cooked_at?: string | null;
};
const DAY_COLS = 'weekday,kind,recipe_id,serves,bought_kind,bought_recipe_id,bought_serves,was_kind,was_recipe_id';
type WeekRow = {
  id: string;
  week_start: string;
  day_count: number;
  plan_step: number;
  plan_step_max: number;
  handed_over_by: string | null;
  shop_done_by: string | null;
  week_days: DayRow[];
  stock_items: { ingredient_id: string; qty: number; note: string; use_by: string | null; status: 'have' | 'gone' | null; added_by_user: boolean; position: number; updated_at: string }[];
  week_regulars: { regular_id: string; on: boolean }[];
  carry_over: { ingredient_id: string }[];
  shopping_ticks: { item_key: string; ticked: boolean }[];
};

type CurrentRow = {
  id: string;
  week_start: string;
  day_count: number;
  finished_at: string | null;
  handed_over_by: string | null;
  shop_done_by: string | null;
  week_days: DayRow[];
  missed_items: { ingredient_id: string; position: number; topped_up_at: string | null; days: number[] | null }[];
};

/** Calls an import Edge Function: `{ recipe }` or `{ error }`. */
async function invokeImport(name: string, body: object): Promise<RawRecipe> {
  const { data, error } = await supabase.functions.invoke<{ recipe?: RawRecipe; error?: ImportFailure }>(name, { body });
  if (error || !data) throw new ImportError('unknown');
  if (data.recipe) return data.recipe;
  throw new ImportError(data.error ?? 'unknown');
}

/** List keys are ingredient ids, or `rg_<regular id>`; ticks are stored as `ing:<id>` / `reg:<id>`. */
const REG = 'rg_';
const toItemKey = (key: string) => (key.startsWith(REG) ? `reg:${key.slice(REG.length)}` : `ing:${key}`);
const fromItemKey = (k: string) => (k.startsWith('reg:') ? REG + k.slice(4) : k.slice(4));

const mealOf = (kind: DayRow['kind'] | undefined, recipe: string | null | undefined) => (kind === 'no_meal' ? NO_MEAL : kind === 'meal' ? (recipe ?? null) : null);

const toDay = (r: DayRow): Day => ({
  meal: mealOf(r.kind, r.recipe_id),
  serves: r.serves,
  ...(r.bought_kind ? { bought: { meal: mealOf(r.bought_kind, r.bought_recipe_id), serves: r.bought_serves ?? r.serves } } : {}),
  ...(r.was_kind ? { was: mealOf(r.was_kind, r.was_recipe_id) } : {}),
});

/** A plan's days from its rows: one per day, in order. */
function daysOf(rows: DayRow[], count: number): Day[] {
  const days = emptyDays(count);
  for (const r of rows) if (r.weekday < count) days[r.weekday] = toDay(r);
  return days;
}

const fromDay = (d: Day) => ({
  kind: d.meal === NO_MEAL ? 'no_meal' : d.meal ? 'meal' : null,
  recipe_id: d.meal && d.meal !== NO_MEAL ? d.meal : null,
  serves: d.serves,
});

const CURRENT_COLS = `id,week_start,day_count,finished_at,handed_over_by,shop_done_by,week_days(${DAY_COLS},cooked_at),missed_items(ingredient_id,position,topped_up_at,days)` as const;

/** A finished plan from its row. */
function toCurrent(row: CurrentRow): CurrentData {
  const missed = [...row.missed_items].sort((a, b) => a.position - b.position);
  const topped: Record<string, boolean> = {};
  const missedDays: Record<string, number[]> = {};
  for (const m of missed) {
    if (m.topped_up_at) topped[m.ingredient_id] = true;
    if (m.days) missedDays[m.ingredient_id] = m.days;
  }
  const cooked: Record<number, boolean> = {};
  for (const d of row.week_days) if (d.cooked_at) cooked[d.weekday] = true;
  const shop = { handover: { by: row.handed_over_by, doneBy: row.shop_done_by }, ...(row.finished_at ? { finished: toISODate(todayIn(undefined, new Date(row.finished_at))) } : {}) };
  return { weekId: row.id, weekStart: row.week_start, ...shop, week: { days: daysOf(row.week_days, row.day_count), missed: missed.map((m) => m.ingredient_id), topped, missedDays, cooked } };
}

function must<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Recipes and ingredients are keyed by their database ids. */
const INGREDIENT = 'id,name,unit,aisle,pack_size,pack_label';
const toItem = (i: IngredientRow): CatalogueItem => ({ label: i.name, unit: i.unit, aisle: i.aisle, pack: Number(i.pack_size), packLabel: i.pack_label });

export const supabaseBackend: Backend = {
  async loadKitchen() {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const [ings, recipes] = await Promise.all([
      supabase.from('ingredients').select(INGREDIENT).returns<IngredientRow[]>(),
      supabase
        .from('recipes')
        .select('id,name,time_label,base_servings,source,rating,recipe_ingredients(ingredient_id,qty,position),recipe_steps(position,text)')
        .eq('household_id', householdId)
        .order('position')
        .returns<RecipeRow[]>(),
    ]);
    if (ings.error) throw ings.error;
    if (recipes.error) throw recipes.error;
    const cat: Catalogue = {};
    for (const i of ings.data) cat[i.id] = toItem(i);
    return {
      cat,
      recipes: recipes.data.map((r) => ({
        id: r.id,
        name: r.name,
        time: r.time_label,
        base: r.base_servings,
        source: r.source,
        ings: [...r.recipe_ingredients].sort(byPosition).map((x) => ({ k: x.ingredient_id, q: Number(x.qty) })),
        steps: [...r.recipe_steps].sort(byPosition).map((x) => x.text),
        rating: r.rating,
      })),
    };
  },

  async saveRecipe(draft: Draft): Promise<Recipe> {
    const steps = cleanSteps(draft.steps);
    const { data, error } = await supabase.rpc('save_recipe', {
      p_recipe: {
        id: draft.id,
        name: draft.name,
        time_label: draft.time,
        base_servings: draft.base,
        source: draft.source,
        source_url: draft.sourceUrl ?? null,
        ingredients: draft.ings.map((i) => ({ ingredient_id: i.k, qty: i.q })),
        steps,
      },
    });
    if (error) throw error;
    return { ...draft, id: data as string, name: draft.name.trim(), steps };
  },

  async addIngredient(item) {
    const household_id = useSession.getState().householdId;
    if (!household_id) throw new Error('No household');
    const slug = slugOf(item.label);
    const added = await supabase.from('ingredients').insert({ household_id, slug, name: item.label, unit: item.unit, aisle: item.aisle, pack_size: item.pack, pack_label: item.packLabel }).select(INGREDIENT).single<IngredientRow>();
    if (!added.error) return { k: added.data.id, item };
    // 23505: someone in the household added it already.
    if (added.error.code !== '23505') throw added.error;
    const { data, error } = await supabase.from('ingredients').select(INGREDIENT).eq('household_id', household_id).eq('slug', slug).single<IngredientRow>();
    if (error) throw error;
    return { k: data.id, item: toItem(data) };
  },

  async setRating(id, rating) {
    const { error } = await supabase.from('recipes').update({ rating }).eq('id', id);
    if (error) throw error;
  },

  async importLink(url) {
    return invokeImport('import-link', { url });
  },

  async findIdeas(have, wish) {
    const { data, error } = await supabase.functions.invoke<{ ideas?: Idea[]; error?: IdeasFailure; code?: number | string }>('dinner-ideas', { body: { have, wish } });
    // 504 and 546: the server stopped waiting.
    const status = (error as { context?: { status?: number } } | null)?.context?.status;
    if (error || !data) throw new IdeasError(status === 504 || status === 546 ? 'timeout' : 'unknown', status ?? 'no reply');
    if (data.ideas?.length) return data.ideas;
    throw new IdeasError(data.error ?? 'nothing_found', data.code);
  },

  async requestedFeatures() {
    const { data, error } = await supabase.from('feature_requests').select('feature');
    if (error) throw error;
    return data.map((r) => r.feature as Feature);
  },

  async requestFeature(feature) {
    const { error } = await supabase.from('feature_requests').insert({ feature });
    // 23505: asked before.
    if (error && error.code !== '23505') throw error;
  },

  async importPhoto(photo) {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new ImportError('unknown');
    const path = `${householdId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    let body: ArrayBuffer;
    try {
      body = await (await fetch(photo.uri)).arrayBuffer();
    } catch {
      throw new ImportError('unreadable_photo');
    }
    const { error } = await supabase.storage.from('recipe-photos').upload(path, body, { contentType: photo.mimeType, upsert: false });
    if (error) throw new ImportError('unknown');
    return invokeImport('import-photo', { path });
  },

  async loadPlan(): Promise<PlanData> {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const weekId = must(await supabase.rpc('ensure_plan_week', { p_stock: [] })) as string;
    const [week, regulars, usual] = await Promise.all([
      supabase
        .from('weeks')
        .select(
          `id,week_start,day_count,plan_step,plan_step_max,handed_over_by,shop_done_by,week_days(${DAY_COLS}),stock_items(ingredient_id,qty,note,use_by,status,added_by_user,position,updated_at),week_regulars(regular_id,on),carry_over!carry_over_week_id_fkey(ingredient_id),shopping_ticks(item_key,ticked)`,
        )
        .eq('id', weekId)
        .single<WeekRow>(),
      supabase.from('regulars').select('id,name,pack_label,default_on').eq('household_id', householdId).order('position'),
      supabase.from('usual_week').select('weekday,kind,recipe_id,serves').eq('household_id', householdId),
    ]);
    const w = must(week);
    const regs = must(regulars) as { id: string; name: string; pack_label: string; default_on: boolean }[];
    const usualRows = must(usual) as DayRow[];

    const days = daysOf(w.week_days, w.day_count);
    const usualWeek = emptyWeek();
    for (const r of usualRows) usualWeek[r.weekday] = toDay(r);

    // Seeded rows first in their order, then items added by hand in the order they were added.
    const items = [...w.stock_items].sort((a, b) => a.position - b.position || a.updated_at.localeCompare(b.updated_at));
    const seed = (i: WeekRow['stock_items'][number]): StockSeed => ({ k: i.ingredient_id, q: Number(i.qty), note: i.note, ...(i.use_by ? { useBy: i.use_by } : {}) });
    const answers: Answers = {};
    for (const i of items) if (i.status) answers[i.ingredient_id] = i.status;
    const ticked: Ticks = {};
    for (const t of w.shopping_ticks) if (t.ticked) ticked[fromItemKey(t.item_key)] = true;
    const regularsOn: Record<string, boolean> = {};
    for (const r of regs) regularsOn[r.id] = r.default_on;
    for (const r of w.week_regulars) regularsOn[r.regular_id] = r.on;

    return {
      weekId: w.id,
      weekStart: w.week_start,
      regulars: regs.map((r) => ({ k: r.id, label: r.name, packLabel: r.pack_label, on: r.default_on })),
      usual: usualWeek,
      handover: { by: w.handed_over_by, doneBy: w.shop_done_by },
      week: {
        // Plans left on "Anything missing?", a step there used to be, are back on the shop.
        step: Math.min(w.plan_step, 2) as PlanStep,
        stepMax: Math.min(w.plan_step_max, 2) as PlanStep,
        days,
        stock: items.filter((i) => !i.added_by_user).map(seed),
        extra: items.filter((i) => i.added_by_user).map(seed),
        answers,
        carry: w.carry_over.map((c) => c.ingredient_id),
        regularsOn,
        ticked,
      },
    };
  },

  async setDays(weekId, days) {
    must(
      await supabase
        .from('week_days')
        .upsert(days.map(({ weekday, day }) => ({ week_id: weekId, weekday, ...fromDay(day), updated_at: new Date().toISOString() })), { onConflict: 'week_id,weekday' }),
    );
  },

  async setDates(weekId, start, count) {
    must(await supabase.rpc('set_plan_dates', { p_week: weekId, p_start: start, p_count: count }));
  },

  async handOver(weekId, event) {
    must(await supabase.rpc('shop_handover', { p_week: weekId, p_event: event }));
  },

  async setAnswer(weekId, k, value) {
    must(await supabase.from('stock_items').update({ status: value }).eq('week_id', weekId).eq('ingredient_id', k));
  },

  async addStock(weekId, item) {
    must(
      await supabase
        .from('stock_items')
        .upsert({ week_id: weekId, ingredient_id: item.k, qty: item.q, note: item.note, status: 'have', added_by_user: true, position: 1000, updated_at: new Date().toISOString() }, { onConflict: 'week_id,ingredient_id' }),
    );
  },

  async setStockQty(weekId, k, q) {
    must(await supabase.from('stock_items').update({ qty: q, updated_at: new Date().toISOString() }).eq('week_id', weekId).eq('ingredient_id', k));
  },

  async setStockUseBy(weekId, k, useBy) {
    must(await supabase.from('stock_items').update({ use_by: useBy }).eq('week_id', weekId).eq('ingredient_id', k));
  },

  async setRegular(weekId, k, on) {
    must(await supabase.from('week_regulars').upsert({ week_id: weekId, regular_id: k, on }, { onConflict: 'week_id,regular_id' }));
  },

  async setStep(weekId, step, stepMax) {
    must(await supabase.from('weeks').update({ plan_step: step, plan_step_max: stepMax }).eq('id', weekId));
  },

  async setTick(weekId, key, ticked) {
    must(
      await supabase
        .from('shopping_ticks')
        .upsert(
          { week_id: weekId, item_key: toItemKey(key), ticked, updated_at: new Date().toISOString(), updated_by: useSession.getState().session?.user.id ?? null },
          { onConflict: 'week_id,item_key' },
        ),
    );
  },

  async finishPlan(weekId, { missed, carry, stock }) {
    must(
      await supabase.rpc('finish_plan_week', {
        p_week: weekId,
        p_missed: missed,
        p_carry: carry,
        p_stock: stock.map((s) => ({ ingredient_id: s.k, qty: s.q, note: s.note, use_by: s.useBy ?? null })),
      }),
    );
  },

  async loadCalendar(from, to) {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const rows = must(
      await supabase
        .from('weeks')
        .select(`id,week_start,day_count,week_days(${DAY_COLS})`)
        .eq('household_id', householdId)
        .lte('week_start', to)
        .gte('week_end', from)
        .in('status', ['current', 'past'])
        .order('finished_at', { ascending: true, nullsFirst: true }),
    ) as CurrentRow[];
    const out = new Map<string, ConfirmedDay>();
    // Finished last wins.
    for (const w of rows) {
      const start = fromISODate(w.week_start);
      daysOf(w.week_days, w.day_count).forEach((day, index) => {
        const date = toISODate(addDays(start, index));
        if (date >= from && date <= to) out.set(date, { date, weekId: w.id, index, day });
      });
    }
    return [...out.values()];
  },

  async saveRegular(item) {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const cols = { name: item.label.trim(), pack_label: item.packLabel.trim(), default_on: item.on };
    if (item.k) {
      must(await supabase.from('regulars').update(cols).eq('id', item.k));
      return { k: item.k, label: cols.name, packLabel: cols.pack_label, on: cols.default_on };
    }
    const last = must(await supabase.from('regulars').select('position').eq('household_id', householdId).order('position', { ascending: false }).limit(1)) as { position: number }[];
    const row = must(
      await supabase
        .from('regulars')
        .insert({ ...cols, household_id: householdId, slug: `own-${Date.now().toString(36)}`, position: (last[0]?.position ?? 0) + 1 })
        .select('id')
        .single(),
    ) as { id: string };
    return { k: row.id, label: cols.name, packLabel: cols.pack_label, on: cols.default_on };
  },

  async deleteRegular(k) {
    must(await supabase.from('regulars').delete().eq('id', k));
  },

  async setUsualDay(weekday, day) {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    if (!day || !day.meal) {
      must(await supabase.from('usual_week').delete().eq('household_id', householdId).eq('weekday', weekday));
      return;
    }
    const d = fromDay(day);
    must(await supabase.from('usual_week').upsert({ household_id: householdId, weekday, kind: d.kind, recipe_id: d.recipe_id, serves: d.serves }));
  },

  async loadCurrent(today): Promise<CurrentData | null> {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const row = must(
      await supabase
        .from('weeks')
        .select(CURRENT_COLS)
        .eq('household_id', householdId)
        .lte('week_start', today)
        .gte('week_end', today)
        .in('status', ['current', 'past'])
        .order('finished_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle<CurrentRow>(),
    );
    if (!row) return null;
    return toCurrent(row);
  },

  async loadAhead(today) {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const rows = must(
      await supabase
        .from('weeks')
        .select(CURRENT_COLS)
        .eq('household_id', householdId)
        .gte('week_end', today)
        .in('status', ['current', 'past'])
        .order('finished_at', { ascending: true, nullsFirst: true }),
    ) as CurrentRow[];
    return rows.map(toCurrent);
  },

  async startCurrent(today) {
    const id = must(await supabase.rpc('start_today', { p_date: today })) as string | null;
    return id ? supabaseBackend.loadCurrent(today) : null;
  },

  async changeDay(weekId, index, day, change) {
    const d = fromDay(day);
    must(
      await supabase.rpc('change_finished_day', {
        p_week: weekId,
        p_index: index,
        p_kind: d.kind,
        p_recipe: d.recipe_id,
        p_serves: d.serves,
        p_stock: change.stock.map((x) => ({ ingredient_id: x.k, qty: x.q, note: x.note })),
        p_topup: change.topUp,
      }),
    );
  },

  async setCooked(weekId, index, on) {
    must(await supabase.from('week_days').update({ cooked_at: on ? new Date().toISOString() : null }).eq('week_id', weekId).eq('weekday', index));
  },

  async setTopped(weekId, k, on) {
    must(await supabase.from('missed_items').update({ topped_up_at: on ? new Date().toISOString() : null }).eq('week_id', weekId).eq('ingredient_id', k));
  },
};
