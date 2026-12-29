/** The meal picker: which recipes it offers, in what order, with what note. */
import { listJoin, plural, shortName } from './format';
import type { Catalogue, Day, Pantry, Recipe, RecipeBook } from './types';
import { dayNeeds, NO_MEAL } from './week';

/**
 * - `fix`: swapping a dinner on the Gaps step; recipes that need fewest things not bought come first.
 * - `plan`: planning the week; recipes using the most unused stock come first.
 * - `tonight`: changing tonight's dinner in the current week; recipes keep their order.
 */
export type PickerMode = 'fix' | 'plan' | 'tonight';

export type PickerOption = {
  id: string;
  name: string;
  time: string;
  note: string;
  /** muted: the cooking time; good: uses what you've got; warn: needs things you didn't buy. */
  tone: 'muted' | 'good' | 'warn';
};

export type PickerInput = {
  recipes: readonly Recipe[];
  cat: Catalogue;
  mode: PickerMode;
  /** The day's current meal: hidden from the list. */
  current: string | null;
  query?: string;
  /** For `fix`: stock marked Have plus everything ticked. */
  got?: ReadonlySet<string>;
  /** For `plan`: stock marked Have that no planned dinner uses yet. */
  unused?: ReadonlySet<string>;
};

export function pickerOptions({ recipes, cat, mode, current, query = '', got = new Set(), unused = new Set() }: PickerInput): PickerOption[] {
  const q = query.trim().toLowerCase();
  const rows = recipes
    .filter((m) => m.id !== current && (!q || m.name.toLowerCase().includes(q)))
    .map((m) => {
      let note = m.time;
      let tone: PickerOption['tone'] = 'muted';
      let sortKey = 0;
      if (mode === 'fix') {
        const miss = m.ings.filter((ing) => !got.has(ing.k)).length;
        sortKey = miss;
        note = miss ? `Needs ${plural(miss, 'thing', 'things')} you didn’t buy` : 'Uses only what you’ve got';
        tone = miss ? 'warn' : 'good';
      } else if (mode === 'plan') {
        const uses = m.ings.filter((ing) => unused.has(ing.k)).map((ing) => shortName(cat[ing.k]?.label ?? ing.k));
        if (uses.length) {
          note = `Uses ${listJoin(uses)} from home`;
          tone = 'good';
          sortKey = -uses.length;
        }
      }
      return { sortKey, option: { id: m.id, name: m.name, time: m.time, note, tone } };
    });
  // Array.prototype.sort is stable, so ties keep recipe order.
  return rows.sort((a, b) => a.sortKey - b.sortKey).map((r) => r.option);
}

/** "No meal needed" is offered unless it's already set, and only when it matches the search. */
export function offerNoMeal(current: string | null, query = ''): boolean {
  const q = query.trim().toLowerCase();
  return current !== NO_MEAL && (!q || 'no meal needed'.includes(q));
}

/** "Not decided yet" clears a day that has something set, when it matches the search. */
export function offerNotDecided(current: string | null, query = ''): boolean {
  return !!current && 'not decided yet'.includes(query.trim().toLowerCase());
}

/** The picker's empty search: "No recipes match “katsu”." */
export function noRecipeMatchPicker(query: string): string {
  return `No recipes match “${query}”.`;
}

export type StockMatchInput = {
  recipes: readonly Recipe[];
  cat: Catalogue;
  book: RecipeBook;
  /** What's at home: stock marked Have, plus anything bought and now not used. */
  pantry: Pantry;
  days: readonly Day[];
  /** The day being picked for: its own dinner doesn't count against the stock. */
  day: number;
  /** The day's meal now: left out. */
  current: string | null;
  query?: string;
};

/** What's at home that these days' dinners don't already use. `skip`: a day not to count. */
export function stockLeft(pantry: Pantry, days: readonly Day[], book: RecipeBook, skip = -1): Pantry {
  const left: Pantry = { ...pantry };
  days.forEach((d, i) => {
    if (i === skip) return;
    for (const [k, q] of dayNeeds(d, book)) left[k] = (left[k] ?? 0) - q;
  });
  return left;
}

/** How much of a recipe is at home: "Have everything", "Have 5 of 6 · need limes" or "Have 3 of 6 · need 3 things". */
export function recipeFit(m: Recipe, left: Pantry, cat: Catalogue): { have: string[]; missing: string[]; note: string } {
  const keys = [...new Set(m.ings.map((i) => i.k))];
  const missing = keys.filter((k) => !((left[k] ?? 0) > 0));
  const have = keys.filter((k) => (left[k] ?? 0) > 0);
  const need = missing.length <= 2 ? listJoin(missing.map((k) => shortName(cat[k]?.label ?? k))) : plural(missing.length, 'thing', 'things');
  return { have, missing, note: missing.length ? `Have ${have.length} of ${keys.length} · need ${need}` : 'Have everything' };
}

/**
 * "From your stock" at the top of the meal picker (agreed, milestone 11): recipes you can mostly
 * make with what's at home that the other planned days don't already use. A recipe is listed when
 * at least half of its ingredients are there; fewest missing first, then most from stock, then
 * recipe order. Notes read "Have everything", "Have 5 of 6 · need limes" or "Have 3 of 6 · need 3 things".
 */
export function stockMatches({ recipes, cat, book, pantry, days, day, current, query = '' }: StockMatchInput): PickerOption[] {
  const left = stockLeft(pantry, days, book, day);
  const q = query.trim().toLowerCase();
  const rows = recipes
    .filter((m) => m.id !== current && (!q || m.name.toLowerCase().includes(q)) && m.ings.length)
    .map((m) => {
      const { have, missing, note } = recipeFit(m, left, cat);
      return { have: have.length, missing: missing.length, option: { id: m.id, name: m.name, time: m.time, note, tone: 'good' as const } };
    })
    .filter((r) => r.have > 0 && r.have * 2 >= r.have + r.missing);
  return rows.sort((a, b) => a.missing - b.missing || b.have - a.have).map((r) => r.option);
}
