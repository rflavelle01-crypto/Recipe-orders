/**
 * Recipes tab state: the household's recipes and catalogue, the draft being edited, and the
 * sheets on top. The draft lives here (not in the screen) so it survives tab switches.
 */
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend, DEMO } from '@/data';
import { ImportError, type Photo } from '@/data/backend';
import { pickCookbookPhoto } from '@/data/photo';
import {
  addIngredient,
  addStep,
  cleanSteps,
  draftFrom,
  draftFromImport,
  draftProblem,
  editStep,
  emptyDraft,
  IMPORT_FAILED,
  isDirty,
  LINK_NOTE,
  moveStep,
  NAME_ERROR,
  NO_INGREDIENTS_TOAST,
  PHOTO_NOTE,
  removeIngredient,
  removeStep,
  saveToast,
  stepBase,
  stepIngredient,
  urlProblem,
  type Catalogue,
  type Draft,
  type ImportMethod,
  type Rating,
  type RawRecipe,
  type Recipe,
  slugOf,
  type CatalogueItem,
} from '@/domain';
import { showToast } from '@/ui/toast';

export type RecipesSheet = 'add' | 'link' | 'photo' | 'ing' | 'unsaved' | null;
/** What to do once the unsaved-changes sheet is answered. */
export type Pending = { type: 'open'; id: string } | { type: 'add' } | { type: 'list' } | null;

/** Where a new recipe goes once saved: started from the picker's "+ Add a new recipe for Tuesday". */
/**
 * `plan`: a day of the week being planned. `cur`: tonight, in the current week. `suggest`: choose the
 * day once it's saved (dinner suggestions, milestone 18; `day` isn't used).
 */
export type ReturnTo = { ctx: 'plan' | 'cur' | 'suggest'; day: number };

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
  /** Import: the pasted link, what's wrong with it, and an import under way or failed. */
  importUrl: string;
  urlErr: string;
  importErr: string;
  importing: boolean;
  /** Ingredient lines an import couldn't match, listed under the review note. */
  unmatched: string[];
};

type Actions = {
  load(force?: boolean): Promise<void>;
  /** Open a recipe in the editor (asks first if another draft is unsaved). */
  open(id: string): void;
  /** Header "New": the add sheet (asks first if a draft is unsaved). */
  openAdd(): void;
  /** The add sheet, for a recipe that goes on a day once saved. */
  openAddFor(rt: ReturnTo): void;
  /** Add sheet → "Paste a link" / "Photo of a cookbook page". */
  openLink(): void;
  openPhoto(): void;
  setUrl(url: string): void;
  /** Link sheet → "Import recipe". */
  importLink(): Promise<void>;
  /** Dinner ideas online (milestone 14): imports the idea's page, for the day it was found for. */
  openLinkFor(rt: ReturnTo, url?: string): Promise<void>;
  importIdea(url: string, rt: ReturnTo): Promise<void>;
  /** Photo sheet → "Take or choose a photo". */
  importPhoto(): Promise<void>;
  /** Add sheet → "Write your own". */
  writeOwn(): void;
  back(): void;
  setName(name: string): void;
  stepBase(direction: 1 | -1): void;
  stepIngredient(index: number, direction: 1 | -1): void;
  removeIngredient(index: number): void;
  openIngredients(): void;
  addIngredient(k: string): void;
  /** Adds one of your own to the list. Its key, or null if it didn't save. */
  createIngredient(item: CatalogueItem): Promise<string | null>;
  addStep(): void;
  editStep(index: number, text: string): void;
  moveStep(index: number, direction: 1 | -1): void;
  removeStep(index: number): void;
  save(): Promise<boolean>;
  /** Favourite or Not again; the same one again clears it. */
  rate(id: string, rating: Rating, from: 'tonight' | 'recipe'): Promise<void>;
  discard(): void;
  closeSheet(): void;
  unsavedSave(): Promise<void>;
  unsavedDiscard(): void;
  reset(): void;
};

const initial: State = {
  status: 'idle',
  cat: {},
  recipes: [],
  draft: null,
  note: '',
  nameErr: '',
  sheet: null,
  pending: null,
  saving: false,
  returnTo: null,
  importUrl: '',
  urlErr: '',
  importErr: '',
  importing: false,
  unmatched: [],
};

/** Each import gets a number; closing the sheet makes a late answer stale. */
let importRun = 0;

/** How long after a change a saved recipe saves itself. */
export const AUTOSAVE_MS = 700;
let autosave: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<boolean> = Promise.resolve(true);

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
    if (!d) return;
    set({ draft: fn(d) });
    // A saved recipe saves itself as you go (milestone 17). A new one waits for "Add recipe".
    if (!d.id) return;
    clearTimeout(autosave);
    autosave = setTimeout(() => void saveNow(), AUTOSAVE_MS);
  };
  /** Saves changes to a recipe that's already in the library, keeping it open. False if it can't be saved. */
  const saveNow = (): Promise<boolean> => {
    clearTimeout(autosave);
    saving = saving.then(async () => {
      const d = get().draft;
      if (!d?.id || !dirty()) return true;
      if (draftProblem(d)) return false;
      try {
        const r = await backend().saveRecipe(d);
        set({ recipes: get().recipes.map((x) => (x.id === r.id ? r : x)) });
        track('recipe_saved', { is_new: false, ingredients: r.ings.length, steps: cleanSteps(r.steps).length });
        return true;
      } catch {
        showToast(SAVE_FAILED);
        return false;
      }
    });
    return saving;
  };
  /**
   * Leaving the draft: a saved recipe's changes are saved first; a new recipe, or one that can't be
   * saved as it is (no name, no ingredients), asks. `go` runs once it's fine to leave.
   */
  const leave = (pending: Pending, go: () => void, rt?: ReturnTo) => {
    const d = get().draft;
    if (!d || !dirty()) return go();
    if (!d.id || draftProblem(d)) return set({ sheet: 'unsaved', pending, ...(rt ? { returnTo: rt } : {}) });
    void saveNow().then((ok) => {
      if (ok && !dirty()) go();
      // No signal: ask, so you can still leave.
      else if (!ok) set({ sheet: 'unsaved', pending, ...(rt ? { returnTo: rt } : {}) });
    });
  };
  const openNow = (id: string) => {
    const r = get().recipes.find((x) => x.id === id);
    if (r) set({ draft: draftFrom(r), note: '', nameErr: '', sheet: null, unmatched: [] });
  };
  const clearDraft = () => set({ draft: null, note: '', nameErr: '', returnTo: null, unmatched: [] });

  /** Runs an import; a good one opens the draft with its review note, a failed one says why. */
  const runImport = async (method: ImportMethod, fetchRecipe: () => Promise<RawRecipe | null>) => {
    if (get().importing) return;
    const run = ++importRun;
    set({ importing: true, importErr: '' });
    track('recipe_import_started', { method });
    try {
      const raw = await fetchRecipe();
      if (run !== importRun) return;
      if (!raw) return set({ importing: false });
      await get().load();
      const { draft, unmatched, matched } = draftFromImport(raw, get().cat, method);
      track('recipe_import_succeeded', { method, ingredients: matched, unmatched: unmatched.length });
      set({ draft, note: method === 'link' ? LINK_NOTE : PHOTO_NOTE, unmatched, nameErr: '', sheet: null, importing: false, importUrl: '' });
    } catch (e) {
      if (run !== importRun) return;
      const reason = e instanceof ImportError ? e.reason : 'unknown';
      track('recipe_import_failed', { method, reason });
      set({ importing: false, importErr: IMPORT_FAILED[reason === 'invalid_url' ? 'fetch_failed' : reason] });
    }
  };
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
      leave({ type: 'open', id }, () => openNow(id));
    },

    openAdd() {
      leave({ type: 'add' }, () => set({ sheet: 'add' }));
    },

    openAddFor(rt) {
      leave({ type: 'add' }, () => set({ sheet: 'add', returnTo: rt }), rt);
    },

    openLink: () => set({ sheet: 'link', importUrl: '', urlErr: '', importErr: '' }),
    openPhoto: () => set({ sheet: 'photo', importErr: '' }),
    setUrl: (importUrl) => set({ importUrl, urlErr: '', importErr: '' }),

    async importLink() {
      if (get().importing) return;
      const url = get().importUrl.trim();
      const problem = urlProblem(url);
      if (problem) {
        track('recipe_import_failed', { method: 'link', reason: 'invalid_url' });
        return set({ urlErr: problem });
      }
      await runImport('link', () => backend().importLink(url));
    },

    async openLinkFor(rt, url = '') {
      // Another recipe's changes come first, as for "+ Add a new recipe".
      if (dirty() && get().draft?.id) await saveNow();
      if (dirty()) return set({ sheet: 'unsaved', pending: { type: 'add' }, returnTo: rt });
      set({ returnTo: rt, sheet: 'link', importUrl: url, urlErr: '', importErr: '' });
    },

    async importIdea(url, rt) {
      await get().openLinkFor(rt, url);
      if (get().sheet === 'link') await get().importLink();
    },

    async importPhoto() {
      if (get().importing) return;
      // The preview reads its sample page without asking for a photo (prototype).
      const photo: Photo | null = DEMO ? { uri: '', mimeType: 'image/jpeg' } : await pickCookbookPhoto();
      if (!photo) return; // picker cancelled: nothing started
      await runImport('photo', () => backend().importPhoto(photo));
    },

    writeOwn() {
      set({ draft: emptyDraft(), note: '', nameErr: '', sheet: null, unmatched: [] });
      track('recipe_import_started', { method: 'manual' });
    },

    back() {
      leave({ type: 'list' }, clearDraft);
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
    async createIngredient(item) {
      try {
        const added = await backend().addIngredient(item);
        set((s) => ({ cat: { ...s.cat, [added.k]: added.item } }));
        track('ingredient_created', { aisle: slugOf(item.aisle).replace(/-/g, '_'), unit: item.unit || 'each' });
        return added.k;
      } catch {
        return null;
      }
    },
    addStep: () => edit(addStep),
    editStep: (i, text) => edit((d) => editStep(d, i, text)),
    moveStep: (i, dir) => edit((d) => moveStep(d, i, dir)),
    removeStep: (i) => edit((d) => removeStep(d, i)),

    async rate(id, rating, from) {
      const before = get().recipes.find((r) => r.id === id);
      if (!before) return;
      const next = before.rating === rating ? null : rating;
      const put = (to: Rating | null | undefined) => {
        const d = get().draft;
        set({ recipes: get().recipes.map((r) => (r.id === id ? { ...r, rating: to } : r)), ...(d?.id === id ? { draft: { ...d, rating: to } } : {}) });
      };
      put(next);
      try {
        await backend().setRating(id, next);
        track('recipe_rated', { rating: next ?? 'none', from });
      } catch {
        put(before.rating);
        showToast(SAVE_FAILED);
      }
    },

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
    closeSheet: () => {
      // An import still running is forgotten.
      importRun++;
      set((s) => ({
        sheet: null,
        pending: null,
        importing: false,
        urlErr: '',
        importErr: '',
        returnTo: (s.sheet === 'add' || s.sheet === 'link' || s.sheet === 'photo') && !s.draft ? null : s.returnTo,
      }));
    },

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

    reset: () => {
      importRun++;
      clearTimeout(autosave);
      saving = Promise.resolve(true);
      set(initial);
    },
  };
});

/** Whether the draft has unsaved changes (drives the tab dot). */
export function useDraftDirty(): boolean {
  return useRecipes((s) => {
    if (!s.draft) return false;
    const savedRecipe = s.draft.id ? (s.recipes.find((r) => r.id === s.draft!.id) ?? null) : null;
    return isDirty(s.draft, savedRecipe);
  });
}
