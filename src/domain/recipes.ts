/** Recipe list rows and the usual week. */
import { DAYS } from './dates';
import { plural } from './format';
import type { Day, Rating, Recipe, RecipeBook } from './types';
import { dinnerOf, NO_MEAL } from './week';

export const RATING_LABEL: Record<Rating, string> = { favourite: 'Favourite', not_again: 'Not again' };

/** "25 min · makes 2 · 6 ingredients" */
export function recipeSub(r: Recipe): string {
  return `${r.time} · makes ${r.base} · ${plural(r.ings.length, 'ingredient', 'ingredients')}`;
}

/** Days each recipe is on in the plan: { fajitas: ['Mon'] }. `labels`: each day's short label. */
export function weekUse(days: readonly Day[], book: RecipeBook, labels: readonly string[] = DAYS): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  days.forEach((d, i) => {
    const m = dinnerOf(d, book);
    if (m) (out[m.id] ??= []).push(labels[i]!);
  });
  return out;
}

/** Recipes whose name contains the search, ignoring case and surrounding spaces. */
export function searchRecipes(recipes: readonly Recipe[], query: string): Recipe[] {
  const q = query.trim().toLowerCase();
  return recipes.filter((m) => !q || m.name.toLowerCase().includes(q));
}

/** A plan or usual day's title. */
export function dayName(day: Day, book: RecipeBook): string {
  const m = dinnerOf(day, book);
  return m ? m.name : day.meal === NO_MEAL ? 'No meal needed' : 'Nothing planned';
}

/** A plan day's second line: the time, "Nothing to buy", or "Tap to add a dinner". */
export function planDaySub(day: Day, book: RecipeBook): string {
  const m = dinnerOf(day, book);
  return m ? m.time : day.meal === NO_MEAL ? 'Nothing to buy' : 'Tap to add a dinner';
}

/** A usual-week day's second line: "25 min · for 2" or "Nothing to buy". */
export function usualDaySub(day: Day, book: RecipeBook): string {
  const m = dinnerOf(day, book);
  return m ? `${m.time} · for ${day.serves}` : 'Nothing to buy';
}
