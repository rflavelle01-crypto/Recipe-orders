/** Days, dinners and serves. */
import { listJoin, shortName } from './format';
import type { Catalogue, Day, Pantry, Recipe, RecipeBook } from './types';

export const MAX_SERVES = 8;
export const MIN_SERVES = 1;
export const NO_MEAL = 'none';

/** Plans run from 1 to 21 days (agreed, milestone 10). */
export const MIN_PLAN_DAYS = 1;
export const MAX_PLAN_DAYS = 21;

export function emptyDays(count: number): Day[] {
  return Array.from({ length: count }, () => ({ meal: null, serves: 2 }));
}

export function emptyWeek(): Day[] {
  return emptyDays(7);
}

export function recipeBook(recipes: readonly Recipe[]): RecipeBook {
  const book: RecipeBook = {};
  for (const r of recipes) book[r.id] = r;
  return book;
}

/** The recipe cooked that day, or null for "No meal needed", an empty day, or a recipe that no longer exists. */
export function dinnerOf(day: Day, book: RecipeBook): Recipe | null {
  if (!day.meal || day.meal === NO_MEAL) return null;
  return book[day.meal] ?? null;
}

export function dinnerCount(days: readonly Day[], book: RecipeBook): number {
  return days.filter((d) => dinnerOf(d, book)).length;
}

/** Days with anything chosen, "No meal needed" included. */
export function plannedCount(days: readonly Day[]): number {
  return days.filter((d) => !!d.meal).length;
}

/** The amount of an ingredient for a day: `q × serves / base`. */
export function scaledQty(q: number, serves: number, base: number): number {
  return (q * serves) / base;
}

/** Serves set when a meal is picked: 4 if the recipe makes 4 or more, otherwise 2. "No meal needed" keeps 2. */
export function defaultServes(meal: Recipe | typeof NO_MEAL): number {
  if (meal === NO_MEAL) return 2;
  return meal.base >= 4 ? 4 : 2;
}

/** Serves after a stepper tap, held between 1 and 8. */
export function stepServes(serves: number, direction: 1 | -1): number {
  const next = serves + direction;
  return next < MIN_SERVES || next > MAX_SERVES ? serves : next;
}

/** Sets a day's meal and serves. What was already bought for the day stays with it. */
export function setDay(days: readonly Day[], index: number, day: Day): Day[] {
  return days.map((d, i) => (i === index ? { ...day, ...(d.bought && !('bought' in day) ? { bought: d.bought } : {}), ...(d.was !== undefined && !('was' in day) ? { was: d.was } : {}) } : d));
}

/** Scaled amounts a meal uses, by ingredient. */
export function mealAmounts(meal: Day['meal'], serves: number, book: RecipeBook): Map<string, number> {
  const out = new Map<string, number>();
  const m = dinnerOf({ meal, serves }, book);
  if (m) for (const ing of m.ings) out.set(ing.k, (out.get(ing.k) ?? 0) + scaledQty(ing.q, serves, m.base));
  return out;
}

const EPS = 1e-9;

/**
 * What a day still needs to buy: its dinner, less anything already bought for that date. A day kept
 * as it was shopped needs nothing.
 */
export function dayNeeds(day: Day, book: RecipeBook): Map<string, number> {
  const need = mealAmounts(day.meal, day.serves, book);
  if (!day.bought) return need;
  const had = mealAmounts(day.bought.meal, day.bought.serves, book);
  for (const [k, q] of need) {
    const left = q - (had.get(k) ?? 0);
    if (left > EPS) need.set(k, left);
    else need.delete(k);
  }
  return need;
}

/** What was bought for a day and is no longer needed after changing it. */
export function dayFreed(day: Day, book: RecipeBook): Map<string, number> {
  const out = new Map<string, number>();
  if (!day.bought) return out;
  const now = mealAmounts(day.meal, day.serves, book);
  for (const [k, q] of mealAmounts(day.bought.meal, day.bought.serves, book)) {
    const left = q - (now.get(k) ?? 0);
    if (left > EPS) out.set(k, left);
  }
  return out;
}

/** Everything freed by changed days, as amounts at home. */
export function freedStock(days: readonly Day[], book: RecipeBook): Pantry {
  const out: Pantry = {};
  for (const d of days) for (const [k, q] of dayFreed(d, book)) out[k] = (out[k] ?? 0) + q;
  return out;
}

/** The picker's "Not decided yet": the day goes back to nothing planned. Not saved as a meal. */
export const NOT_DECIDED = 'not_decided';

/** The day for a picker choice (a recipe id, NO_MEAL or NOT_DECIDED), with its dinner's name if it has one. */
export function chosenDay(choice: string, book: RecipeBook): { day: Day; dinner: string | null } | null {
  if (choice === NOT_DECIDED) return { day: { meal: null, serves: defaultServes(NO_MEAL) }, dinner: null };
  if (choice === NO_MEAL) return { day: { meal: NO_MEAL, serves: defaultServes(NO_MEAL) }, dinner: null };
  const r = book[choice];
  return r ? { day: { meal: r.id, serves: defaultServes(r) }, dinner: r.name } : null;
}

/** The analytics event for a day's new choice. */
export const dayEvent = (meal: Day['meal']) => (meal === NO_MEAL ? 'no_meal_set' : meal ? 'day_meal_set' : 'day_cleared') as 'no_meal_set' | 'day_meal_set' | 'day_cleared';

/** A confirmed day that now has a different dinner (milestone 15). Changed back, it isn't. */
export function isSwapped(day: Day): boolean {
  return !!day.was && !!day.meal && day.was !== day.meal;
}

/** The same for a day of the plan being made, which may cover a date that's already shopped. */
export function isSwappedInPlan(day: Day): boolean {
  return isSwapped(day) || (!!day.bought?.meal && !!day.meal && day.bought.meal !== day.meal);
}

/** A changed confirmed day, keeping what it was first confirmed with. */
export function swapDay(before: Day, after: Day): Day {
  const was = before.was ?? before.meal;
  const { was: _, ...rest } = after;
  return after.meal && was ? { ...rest, was } : rest;
}

/** The day was shopped by an earlier plan and is still as it was bought. */
export function isKept(day: Day): boolean {
  return !!day.bought && day.bought.meal === day.meal && day.bought.serves === day.serves;
}

/** The flag on a changed day that had been shopped: "Bought, now not used: chicken, peppers". */
export function freedLine(day: Day, book: RecipeBook, cat: Catalogue): string | null {
  const keys = [...dayFreed(day, book).keys()];
  return keys.length ? `Bought, now not used: ${listJoin(keys.map((k) => shortLabel(cat, k)))}` : null;
}

/** Ingredients a dinner uses that are marked Have, as short lower-case names ("tortilla wraps"). */
export function fromHome(recipe: Recipe, pantry: Pantry, cat: Catalogue): string[] {
  return recipe.ings.filter((ing) => pantry[ing.k]).map((ing) => shortLabel(cat, ing.k));
}

export function shortLabel(cat: Catalogue, k: string): string {
  return shortName(cat[k]?.label ?? k);
}
