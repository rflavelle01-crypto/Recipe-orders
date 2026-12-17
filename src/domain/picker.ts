/** The meal picker: which recipes it offers, in what order, with what note. */
import { listJoin, plural, shortName } from './format';
import type { Catalogue, Recipe } from './types';
import { NO_MEAL } from './week';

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

/** The picker's empty search: "No recipes match “katsu”." */
export function noRecipeMatchPicker(query: string): string {
  return `No recipes match “${query}”.`;
}
