/**
 * Seeding the stock take (agreed rule, spec section 9): anything bought or at home that the
 * week's dinners don't fully use. The first week has nothing to seed from, so it starts empty.
 */
import { measured } from './format';
import { weekDemand, type ListItem } from './list';
import type { Ticks } from './gaps';
import { AISLES } from './types';
import type { Catalogue, Day, Pantry, RecipeBook, StockSeed, Unit } from './types';
import { dinnerOf } from './week';

/** Leftovers smaller than this share of a pack aren't worth checking. */
const MIN_SHARE = 0.01;

export const NOT_USED_NOTE = 'Not used by any dinner';
export const leftAfterNote = (dinner: string) => `Left after ${dinner}`;

/**
 * What came home from the shop, by ingredient: whole packs of every ticked list item, plus missed
 * items topped up later. Regulars aren't stock.
 */
export function boughtAmounts(list: readonly ListItem[], ticked: Ticks, topped: Partial<Record<string, boolean>>, cat: Catalogue): Pantry {
  const bought: Pantry = {};
  for (const item of list) {
    if (item.kind !== 'ingredient') continue;
    if (!ticked[item.key] && !topped[item.key]) continue;
    const c = cat[item.key];
    if (c) bought[item.key] = item.packs * c.pack;
  }
  return bought;
}

/** Leftovers are rounded down: whole grams, or halves of other units. */
function roundDown(q: number, unit: Unit): number {
  return measured(unit) ? Math.floor(q + 1e-9) : Math.floor(q * 2 + 1e-9) / 2;
}

export type LeftoverInput = {
  /** The week the leftovers come from. */
  days: readonly Day[];
  book: RecipeBook;
  cat: Catalogue;
  /** Stock marked Have in that week's stock take. */
  pantry: Pantry;
  /** What was bought for it (see `boughtAmounts`). */
  bought: Pantry;
  /** Use-by dates set in that week's stock take, by ingredient. */
  useBy?: Partial<Record<string, string>>;
};

/**
 * Stock-take rows for the following week: at home plus bought, less what the dinners use, for
 * anything with a useful amount left. Listed by aisle, then name. The note names the last dinner
 * that uses it ("Left after Chicken fajitas"), or says no dinner used it.
 */
export function leftoverStock({ days, book, cat, pantry, bought, useBy = {} }: LeftoverInput): StockSeed[] {
  const demand = weekDemand(days, book);
  const lastDinner = new Map<string, string>();
  for (const d of days) {
    const m = dinnerOf(d, book);
    if (m) for (const ing of m.ings) lastDinner.set(ing.k, m.name);
  }
  const keys = new Set([...Object.keys(pantry), ...Object.keys(bought)]);
  const rows: StockSeed[] = [];
  for (const k of keys) {
    const c = cat[k];
    if (!c) continue;
    const left = roundDown((pantry[k] ?? 0) + (bought[k] ?? 0) - (demand.get(k)?.q ?? 0), c.unit);
    if (left <= 0 || left < c.pack * MIN_SHARE) continue;
    const last = lastDinner.get(k);
    // A date carries over, unless more was bought: then what's left may well be the new pack.
    const date = bought[k] ? undefined : useBy[k];
    rows.push({ k, q: left, note: last ? leftAfterNote(last) : NOT_USED_NOTE, ...(date ? { useBy: date } : {}) });
  }
  const aisle = (k: string) => AISLES.indexOf(cat[k]!.aisle);
  return rows.sort((a, b) => aisle(a.k) - aisle(b.k) || (cat[a.k]!.label < cat[b.k]!.label ? -1 : 1));
}

/** Aisles whose food goes off within days. */
const FRESH: readonly string[] = ['Fruit & veg', 'Meat & fish', 'Dairy & eggs'];

/** Fresh food just bought that no dinner in the plan uses up: worth a use-by date, if people want to add one (agreed). */
export function freshLeft(stock: readonly StockSeed[], bought: Readonly<Record<string, boolean | undefined>>, cat: Catalogue): string[] {
  return stock.filter((s) => bought[s.k] && !s.useBy && FRESH.includes(cat[s.k]?.aisle ?? '')).map((s) => s.k);
}
