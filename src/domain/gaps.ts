/** After the shop: what's missing, gap cards, and finishing the plan. */
import { listJoin } from './format';
import type { ListItem } from './list';
import type { Catalogue, Day, GapChoice, Pantry, Recipe, RecipeBook } from './types';
import { dayNeeds, dinnerOf } from './week';

export type Ticks = Partial<Record<string, boolean>>;
export type Fixes = Partial<Record<number, GapChoice>>;

/** Ingredient rows left unticked. Regulars never count as missing for dinners. */
export function missingKeys(list: readonly ListItem[], ticked: Ticks): Set<string> {
  return new Set(list.filter((i) => i.kind === 'ingredient' && !ticked[i.key]).map((i) => i.key));
}

/** What the household has after the shop: stock marked Have plus everything ticked. */
export function gotKeys(pantry: Pantry, list: readonly ListItem[], ticked: Ticks): Set<string> {
  const got = new Set(Object.keys(pantry).filter((k) => pantry[k]));
  for (const i of list) if (ticked[i.key]) got.add(i.key);
  return got;
}

export type Gap = { day: number; recipe: Recipe; missing: string[] };

/** One card per dinner with a missing ingredient. A swapped dinner keeps its card. */
export function gapList(days: readonly Day[], book: RecipeBook, missing: ReadonlySet<string>, fixes: Fixes): Gap[] {
  const out: Gap[] = [];
  days.forEach((d, i) => {
    const m = dinnerOf(d, book);
    if (!m) return;
    // Only what this day still had to buy: anything already bought for it isn't missing.
    const needs = dayNeeds(d, book);
    const miss = m.ings.filter((ing) => needs.has(ing.k) && missing.has(ing.k)).map((ing) => ing.k);
    if (fixes[i] === 'swapped' || miss.length) out.push({ day: i, recipe: m, missing: miss });
  });
  return out;
}

export function unresolvedCount(gaps: readonly Gap[], fixes: Fixes): number {
  return gaps.filter((g) => !fixes[g.day]).length;
}

/** Tapping a choice sets it; tapping it again clears it. */
export function chooseFix(fixes: Fixes, day: number, choice: GapChoice): Fixes {
  return { ...fixes, [day]: fixes[day] === choice ? undefined : choice };
}

/** A gap card's lines. */
export function gapText(gap: Gap, choice: GapChoice | undefined, cat: Catalogue) {
  return {
    missing: choice === 'swapped' ? 'Swapped in. Nothing missing now.' : `Missing: ${listJoin(gap.missing.map((k) => cat[k]?.label ?? k))}`,
    status: choice === 'later' ? 'Added to the following week’s list' : choice === 'without' ? 'Cooking without it' : 'Swapped',
    resolved: !!choice,
  };
}

/**
 * Finishing the plan. Missing ingredients of "Buy later" dinners carry over to the next plan;
 * missing ingredients of "Buy later" and "Cook without" dinners become the new current week's
 * missed-in-shop set. Keys keep first-seen order.
 */
export function finishPlan(gaps: readonly Gap[], fixes: Fixes): { carry: string[]; missed: string[] } {
  const carry: string[] = [];
  const missed: string[] = [];
  const add = (a: string[], k: string) => {
    if (!a.includes(k)) a.push(k);
  };
  for (const g of gaps) {
    const fx = fixes[g.day];
    if (fx === 'later') g.missing.forEach((k) => add(carry, k));
    if (fx === 'later' || fx === 'without') g.missing.forEach((k) => add(missed, k));
  }
  return { carry, missed };
}
