/**
 * Dinner suggestions (agreed, milestone 18): "Use it up" on Home for food close to its use-by date,
 * and ideas in the dinner picker.
 */
import { daysBetween, formatDay, fromISODate, type CalDate } from './dates';
import { listJoin, shortName } from './format';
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

export type MealIdea = { recipe: Recipe; note: string; /** The usual dinner it's closest to, if they share anything. */ like: string | null };

/** How alike two dinners are: the share of their ingredients they have in common. */
function alike(a: Recipe, b: Recipe): number {
  const x = new Set(a.ings.map((i) => i.k));
  const y = new Set(b.ings.map((i) => i.k));
  const both = [...x].filter((k) => y.has(k)).length;
  return both / (x.size + y.size - both || 1);
}

/**
 * For choosing a dinner: one like your usual week's, and one unlike them. Neither is usual or already
 * coming up. `turn` moves on to the next pair.
 */
export function mealIdeas(input: SuggestInput, usual: readonly Day[], turn = 0, not: ReadonlySet<string> = new Set()): { usual: MealIdea | null; fresh: MealIdea | null } {
  const known = [...new Set(usual.map((d) => d.meal))].map((id) => (id ? input.book[id] : undefined)).filter((r): r is Recipe => !!r);
  const pool = ranked(input)
    .filter((s) => !not.has(s.recipe.id) && !known.some((k) => k.id === s.recipe.id))
    .map((s) => {
      const best = known.map((k) => ({ name: k.name, score: alike(k, s.recipe) })).sort((a, b) => b.score - a.score)[0];
      return { recipe: s.recipe, note: s.note, like: best?.score ? best.name : null, score: best?.score ?? 0, home: s.have.length };
    })
    .sort((a, b) => b.score - a.score);
  // The more alike half, most alike first; then the rest, least alike first.
  // Within each, favourites, then the ones that use most of what's at home and spare come first (sorting is stable).
  const byHome = (a: { home: number; recipe: Recipe }, b: { home: number; recipe: Recipe }) => favouriteFirst(a.recipe) - favouriteFirst(b.recipe) || b.home - a.home;
  const half = pool.slice(0, Math.ceil(pool.length / 2)).filter((x) => x.like);
  const rest = pool.filter((x) => !half.includes(x)).reverse().sort(byHome);
  const like = [...half].sort(byHome);
  const at = (list: typeof pool): MealIdea | null => {
    const x = list.length ? list[turn % list.length]! : null;
    return x && { recipe: x.recipe, note: x.note, like: x.like };
  };
  return { usual: at(like), fresh: at(rest) };
}

export type DetailedIdea = RecipeSuggestion & { why: string };

/** How many of each to show. */
const IDEAS_EACH = 3;

/**
 * "More ideas" in the dinner picker (agreed): dinners that share food with what's planned, then ones
 * that use what's at home, then the rest. Each is listed once, and none that's already coming up.
 */
export function moreIdeas(input: SuggestInput, not: ReadonlySet<string> = new Set()): { plan: DetailedIdea[]; home: DetailedIdea[]; other: DetailedIdea[] } {
  const { cat, book } = input;
  const coming = [...new Set([...input.days, ...(input.dinners ?? [])].map((d) => d.meal))].map((id) => (id ? book[id] : undefined)).filter((r): r is Recipe => !!r);
  const pool = ranked(input).filter((s) => !not.has(s.recipe.id));
  const plan = pool
    .map((s) => {
      const best = coming
        .map((c) => ({ name: c.name, keys: [...new Set(s.recipe.ings.map((i) => i.k))].filter((k) => c.ings.some((i) => i.k === k)) }))
        .sort((a, b) => b.keys.length - a.keys.length)[0];
      return { s, best };
    })
    // One thing in common, such as onions, says little.
    .filter((x) => (x.best?.keys.length ?? 0) >= 2)
    .sort((a, b) => b.best!.keys.length - a.best!.keys.length)
    .slice(0, IDEAS_EACH)
    .map(({ s, best }) => ({ ...s, why: `Shares ${listJoin(best!.keys.slice(0, 3).map((k) => shortName(cat[k]?.label ?? k)))} with ${best!.name}` }));
  const rest = pool.filter((s) => !plan.some((x) => x.recipe.id === s.recipe.id));
  const home = rest.filter((s) => s.have.length).slice(0, IDEAS_EACH).map((s) => ({ ...s, why: s.note }));
  const other = rest.filter((s) => !s.have.length).slice(0, IDEAS_EACH).map((s) => ({ ...s, why: '' }));
  return { plan, home, other };
}
