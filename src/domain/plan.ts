/**
 * The week being planned, put together from the rules in this folder. Screens read
 * `derivePlanWeek` and change state with the small helpers next to each rule.
 */
import { missingKeys, notBought, type Ticks } from './gaps';
import { regularsDefault, shoppingList, tickProgress, unusedStock, type ListItem } from './list';
import { anyAnswered, openCount, pantryOf, stockItems, type Answers } from './stock';
import { planAction, type PlanAction, type PlanProgress } from './status';
import type { MissedDays } from './current';
import type { Catalogue, Day, Pantry, PlanStep, Recipe, RecipeBook, Regular, StockSeed } from './types';
import { dinnerCount, emptyDays, freedStock, plannedCount, recipeBook } from './week';

export type Kitchen = {
  cat: Catalogue;
  recipes: readonly Recipe[];
  regulars: readonly Regular[];
};

export type PlanWeek = {
  step: PlanStep;
  stepMax: PlanStep;
  days: Day[];
  /** Stock seeded for this week's stock take. */
  stock: StockSeed[];
  /** Items added to the stock take by hand. */
  extra: StockSeed[];
  answers: Answers;
  /** Ingredients carried over from the last plan. */
  carry: string[];
  regularsOn: Partial<Record<string, boolean>>;
  ticked: Ticks;
};

export type CurrentWeek = {
  days: Day[];
  missed: string[];
  topped: Partial<Record<string, boolean>>;
  /** Missed items only some days are waiting for, by day index. Others are missing from every dinner that uses them. */
  missedDays?: MissedDays;
  /** Dinners marked as made, by day index (agreed, milestone 13). */
  cooked?: Partial<Record<number, boolean>>;
};

/** A fresh plan: empty days, nothing answered or ticked, regulars at their defaults. */
export function newPlanWeek(stock: StockSeed[], carry: string[], regulars: readonly Regular[], count = 7): PlanWeek {
  return { step: 0, stepMax: 0, days: emptyDays(count), stock, extra: [], answers: {}, carry, regularsOn: regularsDefault(regulars), ticked: {} };
}

export type PlanWeekView = {
  book: RecipeBook;
  items: StockSeed[];
  pantry: Pantry;
  list: ListItem[];
  /** What its dinners are still waiting for. */
  missing: string[];
  unused: string[];
  progress: PlanProgress;
  action: PlanAction;
  ticks: ReturnType<typeof tickProgress>;
};

function addPantry(a: Pantry, b: Pantry): Pantry {
  const out = { ...a };
  for (const [k, q] of Object.entries(b)) out[k] = (out[k] ?? 0) + q;
  return out;
}

export function derivePlanWeek(w: PlanWeek, k: Kitchen): PlanWeekView {
  const book = recipeBook(k.recipes);
  const items = stockItems(w.stock, w.extra);
  // At home: stock marked Have, plus anything bought for a shopped day that's since been changed.
  const pantry = addPantry(pantryOf(items, w.answers), freedStock(w.days, book));
  const list = shoppingList({ days: w.days, book, cat: k.cat, pantry, carry: w.carry, regulars: k.regulars, regularsOn: w.regularsOn });
  const ticks = tickProgress(list, w.ticked);
  const progress: PlanProgress = {
    step: w.step,
    stepMax: w.stepMax,
    anyAnswered: anyAnswered(w.answers),
    planned: plannedCount(w.days),
    dinners: dinnerCount(w.days, book),
    open: openCount(items, w.answers),
    listCount: list.length,
    ticked: ticks.got,
  };
  return {
    book,
    items,
    pantry,
    list,
    missing: notBought(w.days, book, missingKeys(list, w.ticked)),
    unused: unusedStock(
      items.map((i) => i.k),
      pantry,
      w.days,
      book,
    ),
    progress,
    action: planAction(progress),
    ticks,
  };
}

/** Whether the unused-stock warning shows: something is planned and some Have stock isn't used. */
export function showUnused(view: Pick<PlanWeekView, 'unused' | 'progress'>): boolean {
  return view.progress.planned > 0 && view.unused.length > 0;
}
