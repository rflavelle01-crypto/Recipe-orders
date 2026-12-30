/**
 * The week being planned, put together from the rules in this folder. Screens read
 * `derivePlanWeek` and change state with the small helpers next to each rule.
 */
import { finishPlan, gapList, gotKeys, missingKeys, unresolvedCount, type Fixes, type Gap, type Ticks } from './gaps';
import { regularsDefault, shoppingList, tickProgress, unusedStock, type ListItem } from './list';
import { anyAnswered, openCount, pantryOf, stockItems, type Answers } from './stock';
import { nextWeekStatus, planAction, stepSegments, type NextWeek, type PlanAction, type PlanProgress } from './status';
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
  /** Ingredients carried over from the last plan ("Buy later"). */
  carry: string[];
  regularsOn: Partial<Record<string, boolean>>;
  ticked: Ticks;
  fixes: Fixes;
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

/** A fresh plan: empty days, nothing answered, ticked or fixed, regulars at their defaults. */
export function newPlanWeek(stock: StockSeed[], carry: string[], regulars: readonly Regular[], count = 7): PlanWeek {
  return { step: 0, stepMax: 0, days: emptyDays(count), stock, extra: [], answers: {}, carry, regularsOn: regularsDefault(regulars), ticked: {}, fixes: {} };
}

export type PlanWeekView = {
  book: RecipeBook;
  items: StockSeed[];
  pantry: Pantry;
  list: ListItem[];
  missing: Set<string>;
  got: Set<string>;
  gaps: Gap[];
  unused: string[];
  progress: PlanProgress;
  next: NextWeek;
  segments: ReturnType<typeof stepSegments>;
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
  const missing = missingKeys(list, w.ticked);
  const gaps = gapList(w.days, book, missing, w.fixes);
  const ticks = tickProgress(list, w.ticked);
  const progress: PlanProgress = {
    step: w.step,
    stepMax: w.stepMax,
    anyAnswered: anyAnswered(w.answers),
    planned: plannedCount(w.days),
    days: w.days.length,
    dinners: dinnerCount(w.days, book),
    open: openCount(items, w.answers),
    listCount: list.length,
    ticked: ticks.got,
    unresolved: unresolvedCount(gaps, w.fixes),
  };
  const next = nextWeekStatus(progress);
  return {
    book,
    items,
    pantry,
    list,
    missing,
    got: gotKeys(pantry, list, w.ticked),
    gaps,
    unused: unusedStock(
      items.map((i) => i.k),
      pantry,
      w.days,
      book,
    ),
    progress,
    next,
    segments: stepSegments(progress, next.state),
    action: planAction(progress),
    ticks,
  };
}

/** Whether the unused-stock warning shows: something is planned and some Have stock isn't used. */
export function showUnused(view: Pick<PlanWeekView, 'unused' | 'progress'>): boolean {
  return view.progress.planned > 0 && view.unused.length > 0;
}

/**
 * Finishing the plan: it becomes the current week straight away, with its missed-in-shop set,
 * and a fresh plan starts with the carried-over items. Only allowed once every gap is resolved.
 */
export function finishWeek(w: PlanWeek, k: Kitchen, nextStock: StockSeed[]): { current: CurrentWeek; plan: PlanWeek } {
  const view = derivePlanWeek(w, k);
  if (view.progress.unresolved) throw new Error('Resolve every gap before finishing');
  const { carry, missed } = finishPlan(view.gaps, w.fixes);
  return {
    current: { days: w.days.map((d) => ({ ...d })), missed, topped: {} },
    plan: newPlanWeek(nextStock, carry, k.regulars),
  };
}

