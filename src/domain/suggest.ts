/**
 * Dinner suggestions (agreed, milestone 18): "Use it up" on Home for food close to its use-by date,
 * and two ideas while shopping, one from what's at home and one from your recipes.
 */
import { addDays, daysBetween, formatDay, fromISODate, toISODate, type CalDate } from './dates';
import { recipeFit, stockLeft } from './picker';
import { freeStock, type Answers } from './stock';
import type { Catalogue, Day, Recipe, RecipeBook, StockSeed } from './types';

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
  const left = stockLeft(freeStock(items, answers), days, book);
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

function ranked(input: SuggestInput): RecipeSuggestion[] {
  const { recipes, items, answers, days, book, cat, dinners = [] } = input;
  const left = stockLeft(freeStock(items, answers), days, book);
  const planned = new Set<string | null>([...days.map((d) => d.meal), ...dinners.map((d) => d.meal)]);
  return recipes
    .filter((r) => r.ings.length && !planned.has(r.id))
    .map((recipe) => ({ recipe, ...recipeFit(recipe, left, cat) }))
    .sort((a, b) => a.missing.length - b.missing.length || b.have.length - a.have.length);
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

/** While shopping, the dinner that needs least buying on top of what's at home. Food to use soon counts first. */
export function stockSuggestion(input: SuggestInput): RecipeSuggestion | null {
  const soon = new Set(dueSoon(input).map((i) => i.k));
  const uses = (s: RecipeSuggestion) => s.have.filter((k) => soon.has(k)).length;
  const fit = ranked(input).filter((s) => s.have.length > 0);
  // Array.prototype.sort is stable, so ties keep the order above.
  return fit.sort((a, b) => uses(b) - uses(a))[0] ?? null;
}

/** While shopping, something else from your recipes that isn't coming up. A different one each day. */
export function recipeIdea(input: SuggestInput, not?: string): RecipeSuggestion | null {
  const all = ranked(input)
    .filter((s) => s.recipe.id !== not)
    .sort((a, b) => (a.recipe.id < b.recipe.id ? -1 : 1));
  return all.length ? all[Math.abs(daysBetween({ y: 2026, m: 1, d: 1 }, input.today)) % all.length]! : null;
}

export type DayChoice = {
  iso: string;
  date: CalDate;
  day: Day | null;
  /** Whose day it is: this plan, another shopped plan, the plan being made, or nobody's yet. */
  source: 'current' | 'confirmed' | 'plan' | 'new';
  index: number;
};

export type DayChoicesInput = {
  today: CalDate;
  current: { weekStart: string; days: readonly Day[]; cooked?: Partial<Record<number, boolean>> } | null;
  confirmed: Readonly<Record<string, { index: number; day: Day }>>;
  plan: { weekStart: string; days: readonly Day[] } | null;
  /** The last date offered, e.g. a use-by date. Otherwise the next seven days and the rest of the plan. */
  until?: string;
};

/** Never more than this many days to choose from. */
const MAX_CHOICES = 14;

/** The days a suggested dinner can go on. Tonight isn't offered once it's cooked. */
export function dayChoices({ today, current, confirmed, plan, until }: DayChoicesInput): DayChoice[] {
  const planEnd = plan ? daysBetween(today, fromISODate(plan.weekStart)) + plan.days.length - 1 : 0;
  const last = until ? Math.max(0, daysBetween(today, fromISODate(until))) : Math.max(6, planEnd);
  const indexIn = (p: { weekStart: string; days: readonly Day[] } | null, date: CalDate) => {
    const i = p ? daysBetween(fromISODate(p.weekStart), date) : -1;
    return p && i >= 0 && i < p.days.length ? i : -1;
  };
  const out: DayChoice[] = [];
  for (let n = 0; n <= last && n < MAX_CHOICES; n++) {
    const date = addDays(today, n);
    const iso = toISODate(date);
    const ci = indexIn(current, date);
    const pi = indexIn(plan, date);
    const c = confirmed[iso];
    if (ci >= 0) {
      if (!current!.cooked?.[ci]) out.push({ iso, date, day: current!.days[ci]!, source: 'current', index: ci });
    } else if (pi >= 0) out.push({ iso, date, day: plan!.days[pi]!, source: 'plan', index: pi });
    else if (c) out.push({ iso, date, day: c.day, source: 'confirmed', index: c.index });
    else out.push({ iso, date, day: null, source: 'new', index: -1 });
  }
  return out;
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
 * coming up. `turn` moves on to the next pair; `more` says there is one.
 */
export function mealIdeas(input: SuggestInput, usual: readonly Day[], turn = 0, not: ReadonlySet<string> = new Set()): { usual: MealIdea | null; fresh: MealIdea | null; more: boolean } {
  const known = [...new Set(usual.map((d) => d.meal))].map((id) => (id ? input.book[id] : undefined)).filter((r): r is Recipe => !!r);
  const pool = ranked(input)
    .filter((s) => !not.has(s.recipe.id) && !known.some((k) => k.id === s.recipe.id))
    .map((s) => {
      const best = known.map((k) => ({ name: k.name, score: alike(k, s.recipe) })).sort((a, b) => b.score - a.score)[0];
      return { recipe: s.recipe, note: s.note, like: best?.score ? best.name : null, score: best?.score ?? 0 };
    })
    .sort((a, b) => b.score - a.score);
  // The more alike half, most alike first; then the rest, least alike first.
  const like = pool.slice(0, Math.ceil(pool.length / 2)).filter((x) => x.like);
  const rest = pool.filter((x) => !like.includes(x)).reverse();
  const at = (list: typeof pool): MealIdea | null => {
    const x = list.length ? list[turn % list.length]! : null;
    return x && { recipe: x.recipe, note: x.note, like: x.like };
  };
  return { usual: at(like), fresh: at(rest), more: like.length > 1 || rest.length > 1 };
}
