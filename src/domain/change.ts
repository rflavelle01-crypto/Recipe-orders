/**
 * Changing a day of a finished plan from Home or Tonight (agreed, milestone 10). Its food was
 * bought, so:
 * - what the old dinner no longer uses goes into the next stock take, marked Have;
 * - what the new dinner needs comes first from that stock take, and the rest goes on Home's
 *   top-up list.
 */
import type { Catalogue, Day, RecipeBook, StockAnswer, StockSeed } from './types';
import { dinnerOf, mealAmounts } from './week';

/** Amounts smaller than this share of a pack aren't worth a stock row or a top-up. */
const MIN_SHARE = 0.01;

export const notUsedNote = (dinner: string) => `Not used: ${dinner}`;

export type DayChange = {
  /** Changes to the next stock take, by ingredient: positive adds (marked Have), negative takes away. */
  stock: StockSeed[];
  /** Ingredients to buy, for Home's top-up list. */
  topUp: string[];
};

export type DayChangeInput = {
  before: Day;
  after: Day;
  book: RecipeBook;
  cat: Catalogue;
  /** The next stock take's rows and answers: what's known to be at home. */
  stock: readonly StockSeed[];
  answers: Partial<Record<string, StockAnswer>>;
  /** What the old dinner was still waiting for: never bought, so changing it frees none. */
  notBought?: readonly string[];
};

export function changeDay({ before, after, book, cat, stock, answers, notBought = [] }: DayChangeInput): DayChange {
  const was = mealAmounts(before.meal, before.serves, book);
  const now = mealAmounts(after.meal, after.serves, book);
  const oldName = dinnerOf(before, book)?.name ?? '';
  const rows: StockSeed[] = [];
  const topUp: string[] = [];
  const worth = (k: string, q: number) => q >= (cat[k]?.pack ?? 0) * MIN_SHARE && q > 0;

  for (const [k, q] of was) {
    const freed = q - (now.get(k) ?? 0);
    if (worth(k, freed) && !notBought.includes(k)) rows.push({ k, q: freed, note: notUsedNote(oldName) });
  }
  for (const [k, q] of now) {
    const extra = q - (was.get(k) ?? 0);
    if (!worth(k, extra)) continue;
    // Take what you can from the stock take (anything not marked Gone), then buy the rest.
    const row = stock.find((s) => s.k === k && answers[k] !== 'gone');
    const take = Math.min(extra, row?.q ?? 0);
    if (take > 0) rows.push({ k, q: -take, note: '' });
    if (worth(k, extra - take)) topUp.push(k);
  }
  return { stock: rows, topUp };
}

/** Takes a change back: exactly what it moved in or out of the stock take, and what the old dinner was waiting for. */
export function undoChange(change: DayChange, dinner: string, waiting: string[]): DayChange {
  return { stock: change.stock.map((r) => ({ k: r.k, q: -r.q, note: r.q < 0 ? notUsedNote(dinner) : '' })), topUp: waiting };
}

/** After changing a confirmed day (milestone 15): "Swapped: Tuesday is now Chorizo pasta · 2 to buy". */
export function changedToast(dayName: string, before: Day, after: Day, dinner: string | null, toBuy: number): string {
  if (!after.meal) return `${dayName}: not decided yet`;
  const swapped = !!before.meal && before.meal !== after.meal;
  const text = !swapped ? `${dayName}: ${dinner ?? 'no meal needed'}` : dinner ? `Swapped: ${dayName} is now ${dinner}` : `Swapped: ${dayName}, no meal needed`;
  return toBuy ? `${text} · ${toBuy} to buy` : text;
}
