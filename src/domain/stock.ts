/** The stock take. */
import { formatDay, fromISODate } from './dates';
import { formatQty, listJoin, plural } from './format';
import type { Catalogue, Pantry, StockAnswer, StockSeed } from './types';

export type Answers = Partial<Record<string, StockAnswer>>;

/** Stock to check: the seeded items, then items added by hand that aren't already there. */
export function stockItems(seeded: readonly StockSeed[], extra: readonly StockSeed[]): StockSeed[] {
  return [...seeded, ...extra.filter((e) => !seeded.some((l) => l.k === e.k))];
}

/** Tapping an answer sets it; tapping the same answer again clears it. */
export function answer(answers: Answers, k: string, value: StockAnswer): Answers {
  return { ...answers, [k]: answers[k] === value ? undefined : value };
}

/** An item added by hand: one pack, marked Have. */
export function addStockItem(
  extra: readonly StockSeed[],
  answers: Answers,
  k: string,
  cat: Catalogue,
): { extra: StockSeed[]; answers: Answers } {
  const c = cat[k];
  if (!c) throw new Error(`Unknown ingredient ${k}`);
  return { extra: [...extra, { k, q: c.pack, note: 'Added by you' }], answers: { ...answers, [k]: 'have' } };
}

export function pantryOf(items: readonly StockSeed[], answers: Answers): Pantry {
  const p: Pantry = {};
  for (const l of items) if (answers[l.k] === 'have') p[l.k] = l.q;
  return p;
}

export function openCount(items: readonly StockSeed[], answers: Answers): number {
  return items.filter((l) => !answers[l.k]).length;
}

export function anyAnswered(answers: Answers): boolean {
  return Object.values(answers).some((v) => !!v);
}

/** A stock row's second line: "250g · Half a bag, opened Thursday", or "250g · Use by Tue 5 Jan". */
export function stockRowSub(item: StockSeed, cat: Catalogue): string {
  const c = cat[item.k];
  return `${formatQty(item.q, c?.unit ?? '')} · ${item.useBy ? `Use by ${formatDay(fromISODate(item.useBy))}` : item.note}`;
}

/** The stock list in two (agreed): what has a use-by date, soonest first, then the rest. */
export function byUseBy(items: readonly StockSeed[]): { dated: StockSeed[]; rest: StockSeed[] } {
  return { dated: items.filter((i) => i.useBy).sort((a, b) => a.useBy!.localeCompare(b.useBy!)), rest: items.filter((i) => !i.useBy) };
}

/** Home's stock line: "4 items at home · 1 to check", or "5 items to check". */
export function stockSummary(items: readonly StockSeed[], answers: Answers): string {
  const have = items.filter((l) => answers[l.k] === 'have').length;
  const open = openCount(items, answers);
  return have ? `${plural(have, 'item', 'items')} at home${open ? ` · ${open} to check` : ''}` : `${plural(open, 'item', 'items')} to check`;
}

/** "Carried over: Coconut milk" */
export function carryLine(carry: readonly string[], cat: Catalogue): string {
  return `Carried over: ${listJoinLabels(carry, cat)}`;
}

function listJoinLabels(keys: readonly string[], cat: Catalogue): string {
  return listJoin(keys.map((k) => cat[k]?.label ?? k));
}

/**
 * Live stock (agreed, milestone 13): a new amount for something at home. The item stays where it
 * is (seeded or added by hand); nothing left means it's gone.
 */
export function setStockQty(stock: readonly StockSeed[], extra: readonly StockSeed[], k: string, q: number): { stock: StockSeed[]; extra: StockSeed[] } {
  const put = (items: readonly StockSeed[]) => items.map((i) => (i.k === k ? { ...i, q } : i));
  return { stock: put(stock), extra: put(extra) };
}

/** A use-by date for something at home, or none (agreed, milestone 18). */
export function setStockUseBy(stock: readonly StockSeed[], extra: readonly StockSeed[], k: string, useBy: string | null): { stock: StockSeed[]; extra: StockSeed[] } {
  const put = (items: readonly StockSeed[]) => items.map((i) => (i.k === k ? { ...i, useBy: useBy ?? undefined } : i));
  return { stock: put(stock), extra: put(extra) };
}

/** What's at home and not needed by a planned dinner: everything not marked Gone. */
export function freeStock(items: readonly StockSeed[], answers: Answers): Pantry {
  const out: Pantry = {};
  for (const i of items) if (answers[i.k] !== 'gone' && i.q > 0) out[i.k] = (out[i.k] ?? 0) + i.q;
  return out;
}

/** Dinner ideas online (milestone 14): what's at home by name, most first, for the search. */
export function stockNames(pantry: Pantry, cat: Catalogue): string[] {
  return Object.entries(pantry)
    .filter(([k, q]) => q > 0 && cat[k])
    .sort((a, b) => b[1] / cat[b[0]]!.pack - a[1] / cat[a[0]]!.pack)
    .map(([k]) => cat[k]!.label);
}
