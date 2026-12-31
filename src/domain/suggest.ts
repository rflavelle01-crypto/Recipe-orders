/**
 * Dinner suggestions (agreed, milestone 18): "Use it up" on Home for food close to its use-by date,
 * and ideas in the dinner picker.
 */
import { daysBetween, formatDay, fromISODate, type CalDate } from './dates';
import { listJoin } from './format';
import { favouriteFirst, recipeFit, stockLeft } from './picker';
import { freeStock, stockNames, type Answers } from './stock';
import { freedStock } from './week';
import type { Catalogue, Day, Pantry, Recipe, RecipeBook, StockSeed } from './types';

/** Food is worth using up from this many days before its use-by date. */
export const USE_SOON_DAYS = 3;

export type SuggestInput = {
  today: CalDate;
  items: readonly StockSeed[];
  answers: Answers;
  recipes: readonly Recipe[];
  book: RecipeBook;
  cat: Catalogue;
  /** The plan being made: its dinners use stock first. */
  days: readonly Day[];
  /** Every dinner still to come, in any plan, with its date (ISO): not suggested again. */
  dinners?: readonly { iso: string; meal: string }[];
};

/** At home, not gone, at most three days from its date, and in no dinner planned by then. Soonest first. */
export function dueSoon({ today, items, answers, days, book, dinners = [] }: SuggestInput): (StockSeed & { useBy: string })[] {
  const left = spareFood({ items, answers, days, book });
  return items
    .filter((i): i is StockSeed & { useBy: string } => {
      if (!i.useBy || answers[i.k] === 'gone' || !((left[i.k] ?? 0) > 0)) return false;
      if (dinners.some((d) => d.iso <= i.useBy! && book[d.meal]?.ings.some((x) => x.k === i.k))) return false;
      const n = daysBetween(today, fromISODate(i.useBy));
      // Past its date it isn't suggested: that's for the cook to judge.
      return n >= 0 && n <= USE_SOON_DAYS;
    })
    .sort((a, b) => a.useBy.localeCompare(b.useBy));
}

export type RecipeSuggestion = { recipe: Recipe; have: string[]; missing: string[]; note: string };

type House = Pick<SuggestInput, 'items' | 'answers' | 'days' | 'book'>;

/** Everything at home that isn't marked Gone, checked or not, with food bought for a day since changed. */
export function houseFood({ items, answers, days, book }: House): Pantry {
  const home = freeStock(items, answers);
  for (const [k, q] of Object.entries(freedStock(days, book))) home[k] = (home[k] ?? 0) + q;
  return home;
}

/** What of it no planned dinner needs (agreed: this is what informs every suggestion). */
export const spareFood = (h: House): Pantry => stockLeft(houseFood(h), h.days, h.book);

/** Its names, most first, for a search online. */
export const spareNames = (input: SuggestInput) => stockNames(spareFood(input), input.cat);

function ranked(input: SuggestInput): RecipeSuggestion[] {
  const { recipes, days, cat, dinners = [] } = input;
  const left = spareFood(input);
  const planned = new Set<string | null>([...days.map((d) => d.meal), ...dinners.map((d) => d.meal)]);
  return recipes
    .filter((r) => r.ings.length && r.rating !== 'not_again' && !planned.has(r.id))
    .map((recipe) => ({ recipe, ...recipeFit(recipe, left, cat) }))
    .sort((a, b) => a.missing.length - b.missing.length || favouriteFirst(a.recipe) - favouriteFirst(b.recipe) || b.have.length - a.have.length);
}

export type UseItUp = { item: StockSeed & { useBy: string }; suggestion: RecipeSuggestion | null };

/** The food to use first, with the recipe that uses it and needs least buying. A food no recipe uses comes last. */
export function firstToUse(input: SuggestInput): UseItUp | null {
  const soon = dueSoon(input);
  if (!soon.length) return null;
  const all = ranked(input);
  for (const item of soon) {
    const suggestion = all.find((s) => s.recipe.ings.some((i) => i.k === item.k));
    if (suggestion) return { item, suggestion };
  }
  return { item: soon[0]!, suggestion: null };
}

/** "use by today", "use by tomorrow" or "use by Thu 31 Dec". */
export function dueText(useBy: string, today: CalDate): string {
  const n = daysBetween(today, fromISODate(useBy));
  return n === 0 ? 'use by today' : n === 1 ? 'use by tomorrow' : `use by ${formatDay(fromISODate(useBy))}`;
}

/** How many dinners "Like one of these" offers. */
const LIKE_COUNT = 5;

/** Dinners to look for something like: favourites, then your usual week's, then any. None rated "not again". */
export function likeChoices(recipes: readonly Recipe[], usual: readonly Day[], count = LIKE_COUNT): Recipe[] {
  const known = new Set(usual.map((d) => d.meal));
  const rank = (r: Recipe) => (r.rating === 'favourite' ? 0 : known.has(r.id) ? 1 : 2);
  return recipes.filter((r) => r.rating !== 'not_again').sort((a, b) => rank(a) - rank(b)).slice(0, count);
}

/** What to ask recipe sites for. */
export const likeWish = (name: string) => `dinners like ${name}, but not ${name} itself`;
export function newWish(usual: readonly Day[], book: RecipeBook): string {
  const names = [...new Set(usual.map((d) => (d.meal ? book[d.meal]?.name : undefined)).filter((n): n is string => !!n))].slice(0, 4);
  return names.length ? `something new, unlike ${listJoin(names)}` : 'something new for a weeknight';
}
