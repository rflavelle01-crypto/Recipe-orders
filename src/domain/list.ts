/** The weekly shopping list. */
import { formatQty, listJoin } from './format';
import { AISLES } from './types';
import type { Aisle, Catalogue, Day, Pantry, RecipeBook, Regular } from './types';
import { dayNeeds, dinnerOf } from './week';

export type Demand = Map<string, { q: number; from: string[] }>;

export const CARRIED_OVER = 'carried over';
/** A carried-over item adds this share of a pack, so it lands on the list as one pack unless it's at home. */
const CARRY_TOKEN = 0.001;
const EPS = 1e-9;
export const REGULAR_PREFIX = 'rg_';

export type ListAisle = Aisle | 'Regulars';

export type ListItem = {
  /** Ingredient key, or `rg_<regular>` for a regular. Ticks are stored against this. */
  key: string;
  kind: 'ingredient' | 'regular';
  aisle: ListAisle;
  name: string;
  packs: number;
  packLabel: string;
  /** "Need 1.1kg · 250g at home · Chicken fajitas, Thai green curry +1", or "Regular". */
  sub: string;
};

/**
 * Scaled amounts per ingredient across the plan's dinners, with the dinners that need each. Days an
 * earlier plan already shopped only add what they need beyond what was bought.
 */
export function weekDemand(days: readonly Day[], book: RecipeBook): Demand {
  const demand: Demand = new Map();
  for (const d of days) {
    const m = dinnerOf(d, book);
    if (!m) continue;
    for (const [k, q] of dayNeeds(d, book)) {
      const row = demand.get(k) ?? { q: 0, from: [] };
      row.q += q;
      if (!row.from.includes(m.name)) row.from.push(m.name);
      demand.set(k, row);
    }
  }
  return demand;
}

/** Packs to buy for a shortfall; nothing when there's no shortfall. */
export function packsFor(short: number, pack: number): number {
  if (short <= EPS) return 0;
  return Math.max(1, Math.ceil(short / pack - EPS));
}

function fromLine(from: readonly string[]): string {
  return from.slice(0, 2).join(', ') + (from.length > 2 ? ` +${from.length - 2}` : '');
}

export type ListInput = {
  days: readonly Day[];
  book: RecipeBook;
  cat: Catalogue;
  pantry: Pantry;
  carry: readonly string[];
  regulars: readonly Regular[];
  regularsOn: Partial<Record<string, boolean>>;
};

/**
 * The list: week demand plus carried-over items, less what's at home, rounded up to whole packs,
 * then one of each regular that's on. Items are in demand order; group them with `byAisle`.
 */
export function shoppingList({ days, book, cat, pantry, carry, regulars, regularsOn }: ListInput): ListItem[] {
  const demand = weekDemand(days, book);
  for (const k of carry) {
    const c = cat[k];
    if (!c) continue;
    const row = demand.get(k) ?? { q: 0, from: [] };
    row.q += c.pack * CARRY_TOKEN;
    row.from.push(CARRIED_OVER);
    demand.set(k, row);
  }
  const items: ListItem[] = [];
  for (const [k, { q, from }] of demand) {
    const c = cat[k];
    if (!c) continue;
    const got = pantry[k] ?? 0;
    const packs = packsFor(Math.max(0, q - got), c.pack);
    if (!packs) continue;
    const need = q >= 0.01 * c.pack ? `Need ${formatQty(q, c.unit)} · ` : '';
    const home = got ? `${formatQty(got, c.unit)} at home · ` : '';
    items.push({ key: k, kind: 'ingredient', aisle: c.aisle, name: c.label, packs, packLabel: c.packLabel, sub: need + home + fromLine(from) });
  }
  for (const r of regulars) {
    if (!regularsOn[r.k]) continue;
    items.push({ key: REGULAR_PREFIX + r.k, kind: 'regular', aisle: 'Regulars', name: r.label, packs: 1, packLabel: r.packLabel, sub: 'Regular' });
  }
  return items;
}

/** "2 × 3 pack" */
export function packText(item: Pick<ListItem, 'packs' | 'packLabel'>): string {
  return `${item.packs} × ${item.packLabel}`;
}

/** Aisle groups in shop order, Regulars last; empty aisles left out. */
export function byAisle(items: readonly ListItem[]): { aisle: ListAisle; items: ListItem[] }[] {
  const order: readonly ListAisle[] = [...AISLES, 'Regulars'];
  return order.map((aisle) => ({ aisle, items: items.filter((i) => i.aisle === aisle) })).filter((g) => g.items.length);
}

/** "19 of 22 got" and the bar's width. */
export function tickProgress(items: readonly ListItem[], ticked: Partial<Record<string, boolean>>) {
  const got = items.filter((i) => ticked[i.key]).length;
  const total = items.length;
  return { got, total, notGot: total - got, label: `${got} of ${total} got`, pct: total ? Math.round((got / total) * 100) : 0 };
}

export function regularsDefault(regulars: readonly Regular[]): Record<string, boolean> {
  const o: Record<string, boolean> = {};
  for (const r of regulars) o[r.k] = r.on;
  return o;
}

/** Stock marked Have that no planned dinner uses, in stock-take order. */
export function unusedStock(stockKeys: readonly string[], pantry: Pantry, days: readonly Day[], book: RecipeBook): string[] {
  const demand = weekDemand(days, book);
  return stockKeys.filter((k) => pantry[k] && !demand.has(k));
}

/** "Not used by any dinner yet: Halloumi. Swap in a meal that uses it before it goes to waste." */
export function unusedLine(keys: readonly string[], cat: Catalogue): string {
  return `Not used by any dinner yet: ${listJoin(keys.map((k) => cat[k]?.label ?? k))}. Swap in a meal that uses it before it goes to waste.`;
}
