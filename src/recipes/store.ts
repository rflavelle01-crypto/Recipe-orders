/**
 * Recipes tab state: the household's recipes and catalogue, the draft being edited, and the
 * sheets on top. The draft lives here (not in the screen) so it survives tab switches.
 */
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import {
  addIngredient,
  addStep,
  cleanSteps,
  draftFrom,
  draftProblem,
  editStep,
  emptyDraft,
  isDirty,
  moveStep,
  NAME_ERROR,
  NO_INGREDIENTS_TOAST,
  removeIngredient,
  removeStep,
  saveToast,
  stepBase,
  stepIngredient,
  type Catalogue,
  type Draft,
  type Recipe,
} from '@/domain';
import { showToast } from '@/ui/toast';

export type RecipesSheet = 'add' | 'ing' | 'unsaved' | null;
/** What to do once the unsaved-changes sheet is answered. */
export type Pending = { type: 'open'; id: string } | { type: 'add' } | { type: 'list' } | null;

/** Where a new recipe goes once saved: started from the picker's "+ Add a new recipe for Tuesday". */
/** `plan`: a day of the week being planned. `cur`: tonight, in the current week. */
export type ReturnTo = { ctx: 'plan' | 'cur'; day: number };

type ReturnHandler = (rt: ReturnTo, recipe: Recipe) => void;
const onReturn = new Map<ReturnTo['ctx'], ReturnHandler>();
/** The Plan and Tonight tabs put a recipe saved from their picker on the day it was for. */
export function registerReturn(ctx: ReturnTo['ctx'], fn: ReturnHandler) {
  onReturn.set(ctx, fn);
}

export const SAVE_FAILED = 'Couldn’t save. Check your connection and try again.';

type State = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  cat: Catalogue;
  recipes: Recipe[];
  draft: Draft | null;
  /** Review note shown above an imported draft (milestone 7). */
  note: string;
  nameErr: string;
  sheet: RecipesSheet;
  pending: Pending;
  saving: boolean;
  returnTo: ReturnTo | null;
};

type Actions = {
  load(force?: boolean): Promise<void>;
  /** Open a recipe in the editor (asks first if another draft is unsaved). */
  open(id: string): void;
  /** Header "New": the add sheet (asks first if a draft is unsaved). */
  openAdd(): void;
  /** The add sheet, for a recipe that goes on a day once saved. */
  openAddFor(rt: ReturnTo): void;
  /** Add sheet → "Write your own". */
  writeOwn(): void;
  back(): void;
  setName(name: string): void;
  stepBase(direction: 1 | -1): void;
  stepIngredient(index: number, direction: 1 | -1): void;
  removeIngredient(index: number): void;
  openIngredients(): void;
  addIngredient(k: string): void;
  addStep(): void;
  editStep(index: number, text: string): void;
  moveStep(index: number, direction: 1 | -1): void;
  removeStep(index: number): void;
  save(): Promise<boolean>;
  discard(): void;
  closeSheet(): void;
  unsavedSave(): Promise<void>;
  unsavedDiscard(): void;
  reset(): void;
};

const initial: State = { status: 'idle', cat: {}, recipes: [], draft: null, note: '', nameErr: '', sheet: null, pending: null, saving: false, returnTo: null };

export const useRecipes = create<State & Actions>((set, get) => {
  const saved = () => {
    const d = get().draft;
    return d?.id ? (get().recipes.find((r) => r.id === d.id) ?? null) : null;
  };
  const dirty = () => {
    const d = get().draft;
    return !!d && isDirty(d, saved());
  };
  const edit = (fn: (d: Draft) => Draft) => {
    const d = get().draft;
    if (d) set({ draft: fn(d) });
  };
  const openNow = (id: string) => {
    const r = get().recipes.find((x) => x.id === id);
    if (r) set({ draft: draftFrom(r), note: '', nameErr: '', sheet: null });
  };
  const clearDraft = () => set({ draft: null, note: '', nameErr: '', returnTo: null });
  const runPending = (p: Pending) => {
    if (!p) return;
    if (p.type === 'open') openNow(p.id);
    else if (p.type === 'add') set({ sheet: 'add' });
  };

  return {
    ...initial,

    async load(force) {
      if (!force && (get().status === 'loading' || get().status === 'ready')) return;
      set({ status: 'loading' });
      try {
        const k = await backend().loadKitchen();
        set({ status: 'ready', cat: k.cat, recipes: k.recipes });
      } catch {
        set({ status: 'error' });
      }
    },

    open(id) {
      const d = get().draft;
      if (d && d.id === id) return;
      if (dirty()) return set({ sheet: 'unsaved', pending: { type: 'open', id } });
      openNow(id);
    },

    openAdd() {
      if (dirty()) return set({ sheet: 'unsaved', pending: { type: 'add' } });
      set({ sheet: 'add' });
    },

    openAddFor(rt) {
      if (dirty()) return set({ sheet: 'unsaved', pending: { type: 'add' }, returnTo: rt });
      set({ sheet: 'add', returnTo: rt });
    },

    writeOwn() {
      set({ draft: emptyDraft(), note: '', nameErr: '', sheet: null });
      track('recipe_import_started', { method: 'manual' });
    },

    back() {
      if (dirty()) return set({ sheet: 'unsaved', pending: { type: 'list' } });
      clearDraft();
    },

    setName: (name) => {
      edit((d) => ({ ...d, name }));
      set({ nameErr: '' });
    },
    stepBase: (dir) => edit((d) => stepBase(d, dir)),
    stepIngredient: (i, dir) => edit((d) => stepIngredient(d, i, dir, get().cat)),
    removeIngredient: (i) => edit((d) => removeIngredient(d, i)),
    openIngredients: () => set({ sheet: 'ing' }),
    addIngredient: (k) => {
      edit((d) => addIngredient(d, k, get().cat));
      set({ sheet: null });
    },
    addStep: () => edit(addStep),
    editStep: (i, text) => edit((d) => editStep(d, i, text)),
    moveStep: (i, dir) => edit((d) => moveStep(d, i, dir)),
    removeStep: (i) => edit((d) => removeStep(d, i)),

    async save() {
      const d = get().draft;
      if (!d || get().saving) return false;
      const problem = draftProblem(d);
      if (problem === 'name') {
        set({ nameErr: NAME_ERROR, sheet: null });
        return false;
      }
      if (problem === 'ingredients') {
        set({ sheet: null });
        showToast(NO_INGREDIENTS_TOAST);
        return false;
      }
      const isNew = !d.id;
      set({ saving: true });
      try {
        const r = await backend().saveRecipe(d);
        const recipes = isNew ? [...get().recipes, r] : get().recipes.map((x) => (x.id === r.id ? r : x));
        const rt = get().returnTo;
        set({ recipes, saving: false });
        clearDraft();
        const back = rt && onReturn.get(rt.ctx);
        if (rt && back) back(rt, r);
        else showToast(saveToast(isNew));
        track('recipe_saved', { is_new: isNew, ingredients: r.ings.length, steps: cleanSteps(r.steps).length });
        return true;
      } catch {
        set({ saving: false });
        showToast(SAVE_FAILED);
        return false;
      }
    },

    discard() {
      const d = get().draft;
      if (!d) return;
      if (dirty()) track('recipe_discarded', { is_new: !d.id });
      clearDraft();
    },

    // Closing the add sheet without starting a recipe forgets the day it was for.
    closeSheet: () => set((s) => ({ sheet: null, pending: null, returnTo: s.sheet === 'add' && !s.draft ? null : s.returnTo })),

    // The day a new recipe is for belongs to the recipe still to come, not the draft being
    // saved or thrown away here (the prototype would put the old draft on that day).
    async unsavedSave() {
      const p = get().pending;
      const rt = get().returnTo;
      set({ returnTo: null });
      if (await get().save()) {
        set({ sheet: null, pending: null, returnTo: rt });
        runPending(p);
      } else set({ returnTo: rt });
    },

    unsavedDiscard() {
      const p = get().pending;
      const rt = get().returnTo;
      get().discard();
      set({ sheet: null, pending: null, returnTo: rt });
      runPending(p);
    },

    reset: () => set(initial),
  };
});

/** Whether the draft has unsaved changes (drives the editor CTA, eyebrow and the tab dot). */
export function useDraftDirty(): boolean {
  return useRecipes((s) => {
    if (!s.draft) return false;
    const savedRecipe = s.draft.id ? (s.recipes.find((r) => r.id === s.draft!.id) ?? null) : null;
    return isDirty(s.draft, savedRecipe);
  });
}
