/** Days, dinners and serves. */
import { shortName } from './format';
import type { Catalogue, Day, Pantry, Recipe, RecipeBook } from './types';

export const MAX_SERVES = 8;
export const MIN_SERVES = 1;
export const NO_MEAL = 'none';

export function emptyWeek(): Day[] {
  return Array.from({ length: 7 }, () => ({ meal: null, serves: 2 }));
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

export function setDay(days: readonly Day[], index: number, day: Day): Day[] {
  return days.map((d, i) => (i === index ? { ...day } : d));
}

/** Ingredients a dinner uses that are marked Have, as short lower-case names ("tortilla wraps"). */
export function fromHome(recipe: Recipe, pantry: Pantry, cat: Catalogue): string[] {
  return recipe.ings.filter((ing) => pantry[ing.k]).map((ing) => shortLabel(cat, ing.k));
}

export function shortLabel(cat: Catalogue, k: string): string {
  return shortName(cat[k]?.label ?? k);
}
