/** Plan: whether each dinner's ingredients are all in, or what it still needs (agreed after milestone 18). */
import { isMissing } from './current';
import { listJoin, plural } from './format';
import type { CurrentWeek } from './plan';
import type { Catalogue, Day, Pantry, RecipeBook } from './types';
import { dayNeeds, dinnerOf, shortLabel } from './week';

/** Amounts are fractions of packs and servings: ignore rounding. */
const EPS = 1e-6;

export type PlanNeedsInput = {
  days: readonly Day[];
  book: RecipeBook;
  /** At home. */
  pantry: Pantry;
  /** Shop items ticked so far. A ticked one covers every day that uses it. */
  ticked: Partial<Record<string, boolean>>;
};

/** What each day of the plan being made still needs, by index. Earlier days use what's at home first. */
export function planNeeds({ days, book, pantry, ticked }: PlanNeedsInput): string[][] {
  const left: Pantry = { ...pantry };
  return days.map((d) => {
    const need: string[] = [];
    for (const [k, q] of dayNeeds(d, book)) {
      const have = left[k] ?? 0;
      left[k] = Math.max(0, have - q);
      if (have + EPS < q && !ticked[k]) need.push(k);
    }
    return need;
  });
}

/** What a shopped day's dinner still needs: missed in the shop and not bought since. */
export function shoppedNeeds(week: CurrentWeek, index: number, day: Day, book: RecipeBook): string[] {
  const keys = new Set((dinnerOf(day, book)?.ings ?? []).map((i) => i.k));
  return [...keys].filter((k) => isMissing(week, k, index));
}

/** "All ingredients in", "Still need limes and mixed peppers" or "Still need 4 things". */
export function readyLine(need: readonly string[], cat: Catalogue): string {
  if (!need.length) return 'All ingredients in';
  return `Still need ${need.length > 2 ? plural(need.length, 'thing', 'things') : listJoin(need.map((k) => shortLabel(cat, k)))}`;
}
