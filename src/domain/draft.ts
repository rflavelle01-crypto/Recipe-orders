/** The recipe editor: drafts, validation and the editor's copy (prototype `renderVals`, recipes part). */
import { plural, startingQty, stepQty } from './format';
import { searchRank } from './ingredient';
import type { Catalogue, Recipe } from './types';

export const MIN_BASE = 1;
export const MAX_BASE = 12;

/** A recipe being edited. A new recipe has no id yet. */
/** A recipe being edited. `sourceUrl`: the page an imported recipe came from. */
export type Draft = Omit<Recipe, 'id'> & { id: string | null; sourceUrl?: string };

/** "Write your own": an empty draft that makes 2. */
export function emptyDraft(): Draft {
  return { id: null, name: '', time: '', base: 2, source: 'house', ings: [], steps: [] };
}

export function draftFrom(recipe: Recipe): Draft {
  return { ...recipe, ings: recipe.ings.map((i) => ({ ...i })), steps: [...recipe.steps] };
}

/** A new draft is always unsaved; an existing one is unsaved once it differs from the saved recipe. */
export function isDirty(draft: Draft, saved: Recipe | null): boolean {
  if (!saved) return true;
  const a = draftFrom(saved);
  return draft.name !== a.name || draft.base !== a.base || draft.time !== a.time || JSON.stringify(draft.ings) !== JSON.stringify(a.ings) || JSON.stringify(draft.steps) !== JSON.stringify(a.steps);
}

export function draftName(draft: Draft): string {
  return draft.name.trim() || 'Untitled recipe';
}

/** Editor eyebrow: "New recipe", "Unsaved changes" or "Recipe". */
export function editorEyebrow(isNew: boolean): string {
  return isNew ? 'New recipe' : 'Recipe';
}

export type DraftProblem = 'name' | 'ingredients';

/** Why a draft can't be saved yet: a name first, then at least one ingredient. */
export function draftProblem(draft: Draft): DraftProblem | null {
  if (!draft.name.trim()) return 'name';
  if (!draft.ings.length) return 'ingredients';
  return null;
}

export const NAME_ERROR = 'Give the recipe a name to save it.';
export const NO_INGREDIENTS_TOAST = 'Add at least one ingredient to save';

export function saveToast(isNew: boolean): string {
  return isNew ? 'Saved to your recipes' : 'Saved';
}

/** "Recipe makes" stepper, 1 to 12. */
export function stepBase(draft: Draft, direction: 1 | -1): Draft {
  const base = draft.base + direction;
  return base < MIN_BASE || base > MAX_BASE ? draft : { ...draft, base };
}

export function baseLabel(base: number): string {
  return `Recipe makes ${plural(base, 'serving', 'servings')}`;
}

export function ingredientCount(draft: Draft): string {
  return plural(draft.ings.length, 'item', 'items');
}

export function stepIngredient(draft: Draft, index: number, direction: 1 | -1, cat: Catalogue): Draft {
  return {
    ...draft,
    ings: draft.ings.map((ing, i) => (i === index ? { ...ing, q: stepQty(ing.q, cat[ing.k]?.unit ?? '', direction) } : ing)),
  };
}

export function removeIngredient(draft: Draft, index: number): Draft {
  return { ...draft, ings: draft.ings.filter((_, i) => i !== index) };
}

/** Adds an ingredient at its starting amount: `min(pack, 200)` for weights, otherwise 1. */
export function addIngredient(draft: Draft, k: string, cat: Catalogue): Draft {
  const c = cat[k];
  if (!c || draft.ings.some((i) => i.k === k)) return draft;
  return { ...draft, ings: [...draft.ings, { k, q: startingQty(c.unit, c.pack) }] };
}

export type IngredientOption = { k: string; name: string; aisle: string };

/** The ingredient sheet: catalogue items not already taken, matching the search: names with a word starting that way first, then A to Z. */
export function ingredientOptions(cat: Catalogue, taken: Iterable<string>, query = ''): IngredientOption[] {
  const q = query.trim();
  const skip = new Set(taken);
  const rank: Record<string, number> = {};
  for (const k of Object.keys(cat)) {
    const r = skip.has(k) ? null : q ? searchRank(cat[k]!.label, q) : 0;
    if (r !== null) rank[k] = r;
  }
  return Object.keys(rank)
    .sort((a, b) => rank[a]! - rank[b]! || cat[a]!.label.localeCompare(cat[b]!.label, 'en-GB'))
    .map((k) => ({ k, name: cat[k]!.label, aisle: cat[k]!.aisle }));
}

// Method steps: the one agreed addition beyond the prototype (spec 4.5).

export function addStep(draft: Draft): Draft {
  return { ...draft, steps: [...draft.steps, ''] };
}

export function editStep(draft: Draft, index: number, text: string): Draft {
  return { ...draft, steps: draft.steps.map((s, i) => (i === index ? text : s)) };
}

export function moveStep(draft: Draft, index: number, direction: 1 | -1): Draft {
  const to = index + direction;
  if (to < 0 || to >= draft.steps.length) return draft;
  const steps = [...draft.steps];
  [steps[index], steps[to]] = [steps[to]!, steps[index]!];
  return { ...draft, steps };
}

export function removeStep(draft: Draft, index: number): Draft {
  return { ...draft, steps: draft.steps.filter((_, i) => i !== index) };
}

/** Steps as saved: trimmed, blanks dropped. */
export function cleanSteps(steps: readonly string[]): string[] {
  return steps.map((s) => s.trim()).filter(Boolean);
}

/** Unsaved-changes sheet title: "Save changes to Thai green curry?" */
export function unsavedTitle(draft: Draft): string {
  return `Save changes to ${draft.name || 'this recipe'}?`;
}

/** "You have changes to Thai green curry that aren’t saved." */
export function unsavedLine(draft: Draft): string {
  return `You have changes to ${draft.name.trim() || 'a new recipe'} that aren’t saved.`;
}

/** Recipes list eyebrow: "8 recipes". */
export function recipesEyebrow(count: number): string {
  return plural(count, 'recipe', 'recipes');
}

/** Shown when a search finds nothing: No recipes match “katsu”. Use New to add it. */
export function noRecipeMatch(query: string): string {
  return `No recipes match “${query}”. Use New to add it.`;
}
