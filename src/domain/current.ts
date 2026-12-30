/** The current week: Tonight, the top-up list and Home's progress. */
import { DAYS } from './dates';
import { formatQty, listJoin, plural } from './format';
import type { Catalogue, Day, Recipe, RecipeBook } from './types';
import { dinnerOf, NO_MEAL, scaledQty } from './week';

export type Topped = Partial<Record<string, boolean>>;

/** The day indexes waiting for a missed item. No entry: every dinner that uses it. */
export type MissedDays = Partial<Record<string, number[]>>;

type Missing = { missed: readonly string[]; topped: Topped; missedDays?: MissedDays };
/** Whether a day's dinner is waiting for a missed item it uses. */
export function isMissing({ missed, topped, missedDays }: Missing, k: string, day: number): boolean {
  return missed.includes(k) && !topped[k] && (missedDays?.[k]?.includes(day) ?? true);
}

/**
 * After changing a day: it waits for exactly these items (change_finished_day does the same). One
 * already missed for every dinner covers it; one already bought is needed again for this day alone.
 */
export function setMissing({ missed, topped, missedDays = {} }: Missing, keys: readonly string[], day: number): { missed: string[]; topped: Topped; missedDays: MissedDays } {
  const out = { missed: [...missed], topped: { ...topped }, missedDays: { ...missedDays } };
  for (const [k, days] of Object.entries(missedDays)) {
    const rest = days!.filter((d) => d !== day);
    if (rest.length) out.missedDays[k] = rest;
    else {
      out.missed = out.missed.filter((x) => x !== k);
      delete out.missedDays[k];
      delete out.topped[k];
    }
  }
  for (const k of keys) {
    const listed = out.missed.includes(k);
    if (!listed) out.missed.push(k);
    if (!listed || out.topped[k]) out.missedDays[k] = [day];
    else if (out.missedDays[k]) out.missedDays[k] = [...out.missedDays[k], day];
    delete out.topped[k];
  }
  return out;
}

export type CurrentWeekInput = {
  days: readonly Day[];
  book: RecipeBook;
  cat: Catalogue;
  /** Ingredients missed in the shop, in the order they were recorded. */
  missed: readonly string[];
  topped: Topped;
  missedDays?: MissedDays;
  /** Today's index in `days`. */
  today: number;
  /** Each day's short label ("Tue", or "Tue 13" in a plan over a week). Defaults to Mon–Sun. */
  labels?: readonly string[];
};

export type TopUpItem = { k: string; name: string; packLabel: string; on: boolean; forDays: string[]; sub: string };

/** The last day index each ingredient is used on. */
export function lastUse(days: readonly Day[], book: RecipeBook): Map<string, number> {
  const last = new Map<string, number>();
  days.forEach((d, i) => {
    const m = dinnerOf(d, book);
    if (!m) return;
    for (const ing of m.ings) last.set(ing.k, Math.max(last.get(ing.k) ?? -1, i));
  });
  return last;
}

/** Missed items a dinner today or later is waiting for, with the days they're for ("For tonight and Thu"). */
export function topUpList({ days, book, cat, missed, topped, missedDays, today, labels = DAYS }: CurrentWeekInput): TopUpItem[] {
  return missed
    .map((k) => {
      const on = !!topped[k];
      const forDays: string[] = [];
      days.forEach((d, i) => {
        const m = dinnerOf(d, book);
        if (i >= today && (missedDays?.[k]?.includes(i) ?? true) && m && m.ings.some((x) => x.k === k)) forDays.push(i === today ? 'tonight' : labels[i]!);
      });
      return { k, name: cat[k]?.label ?? k, packLabel: cat[k]?.packLabel ?? '', on, forDays, sub: `For ${listJoin(forDays)}${on ? ' · got it' : ''}` };
    })
    .filter((t) => t.forDays.length);
}

/** "1 to get", or "All got". */
export function topUpCount(items: readonly TopUpItem[]): string {
  const left = items.filter((t) => !t.on).length;
  return left ? `${left} to get` : 'All got';
}

export function toggleTopped(topped: Topped, k: string): Topped {
  return { ...topped, [k]: !topped[k] };
}

export type Progress = { value: number; total: number; pct: number };
const progress = (value: number, total: number): Progress => ({ value, total, pct: total ? Math.round((value / total) * 100) : 0 });

/**
 * Home's two bars. Items used: distinct ingredients whose last planned use is before today.
 * Dinners cooked: planned dinners before today.
 */
/** Dinners count as cooked once their day is past, or when marked Cooked (milestone 13). */
export function weekProgress(days: readonly Day[], book: RecipeBook, today: number, cooked: Partial<Record<number, boolean>> = {}): { itemsUsed: Progress; dinnersCooked: Progress } {
  const last = lastUse(days, book);
  const used = [...last.values()].filter((i) => i < today).length;
  let dinners = 0;
  let done = 0;
  days.forEach((d, i) => {
    if (!dinnerOf(d, book)) return;
    dinners++;
    if (i < today || cooked[i]) done++;
  });
  return { itemsUsed: progress(used, last.size), dinnersCooked: progress(done, dinners) };
}

export type TonightIngredient = { k: string; name: string; qty: string; missing: boolean };

export type Tonight =
  | { kind: 'meal'; recipe: Recipe; serves: number; ingredients: TonightIngredient[]; missing: string[] }
  | { kind: 'none' }
  | { kind: 'empty' };

/** Tonight's dinner, its scaled ingredients, and which were missed in the shop and not yet topped up. */
export function tonight({ days, book, cat, missed, topped, missedDays, today }: CurrentWeekInput): Tonight {
  const day = days[today];
  if (!day || !day.meal) return { kind: 'empty' };
  const m = dinnerOf(day, book);
  if (!m) return day.meal === NO_MEAL ? { kind: 'none' } : { kind: 'empty' };
  const ingredients = m.ings.map((ing) => {
    const c = cat[ing.k];
    return {
      k: ing.k,
      name: c?.label ?? ing.k,
      qty: formatQty(scaledQty(ing.q, day.serves, m.base), c?.unit ?? ''),
      missing: isMissing({ missed, topped, missedDays }, ing.k, today),
    };
  });
  return { kind: 'meal', recipe: m, serves: day.serves, ingredients, missing: ingredients.filter((i) => i.missing).map((i) => i.name) };
}

/** Home's Tonight card title. */
export function tonightName(t: Tonight): string {
  return t.kind === 'meal' ? t.recipe.name : t.kind === 'none' ? 'No meal needed' : 'Nothing planned';
}

/** Home's Tonight card: "Missing coconut milk", or "3 ingredients missing" (agreed: was "1 ingredient missed in shop"). */
export function missingToday(names: readonly string[]): string {
  return names.length === 1 ? `Missing ${names[0]!.toLowerCase()}` : `${plural(names.length, 'ingredient', 'ingredients')} missing`;
}

/**
 * The link under Home's Tonight card. An empty day offers to choose a dinner. A "No meal needed" day
 * says it was set on purpose (agreed change from the prototype, which offered to choose a dinner).
 */
export function tonightLink(t: Tonight): string {
  return t.kind === 'meal' ? 'Ingredients and method' : t.kind === 'none' ? 'Set for tonight · Change' : 'Choose tonight’s dinner';
}

/** "Not bought yet: Coconut milk. On your Shop list. Or cook without it, or swap tonight’s dinner." */
export function tonightMissingLine(names: readonly string[]): string {
  return `Not bought yet: ${listJoin(names)}. On your Shop list. Or cook without ${names.length === 1 ? 'it' : 'them'}, or swap tonight’s dinner.`;
}
