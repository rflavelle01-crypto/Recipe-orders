/** The recipe editor's rules, from the prototype. */
import {
  addIngredient,
  addStep,
  baseLabel,
  cleanSteps,
  draftFrom,
  draftName,
  draftProblem,
  editorEyebrow,
  editStep,
  emptyDraft,
  ingredientCount,
  ingredientOptions,
  isDirty,
  moveStep,
  noRecipeMatch,
  recipesEyebrow,
  removeIngredient,
  removeStep,
  saveToast,
  stepBase,
  stepIngredient,
  unsavedLine,
  unsavedTitle,
} from '..';
import { CAT, MEALS } from '../seed/prototype';

const thai = MEALS.find((m) => m.id === 'thai')!;

test('a new draft is empty, makes 2 and is always unsaved', () => {
  const d = emptyDraft();
  expect(d).toEqual({ id: null, name: '', time: '', base: 2, source: 'house', ings: [], steps: [] });
  expect(isDirty(d, null)).toBe(true);
});

test('an opened recipe is unsaved only once it changes', () => {
  const d = draftFrom(thai);
  expect(isDirty(d, thai)).toBe(false);
  expect(isDirty({ ...d, name: 'Thai red curry' }, thai)).toBe(true);
  expect(isDirty(stepBase(d, 1), thai)).toBe(true);
  expect(isDirty(stepBase(stepBase(d, 1), -1), thai)).toBe(false);
  expect(isDirty(addStep(d), thai)).toBe(true);
});

test('editing a draft never changes the saved recipe', () => {
  const d = draftFrom(thai);
  stepIngredient(d, 0, 1, CAT);
  editStep(d, 0, 'x');
  expect(thai.ings[0]).toEqual({ k: 'chicken', q: 350 });
});

test('eyebrow and title', () => {
  expect(editorEyebrow(true, true)).toBe('New recipe');
  expect(editorEyebrow(false, true)).toBe('Unsaved changes');
  expect(editorEyebrow(false, false)).toBe('Recipe');
  expect(draftName(emptyDraft())).toBe('Untitled recipe');
  expect(draftName({ ...emptyDraft(), name: '  Stew ' })).toBe('Stew');
  expect(recipesEyebrow(8)).toBe('8 recipes');
  expect(recipesEyebrow(1)).toBe('1 recipe');
});

test('saving needs a name, then at least one ingredient', () => {
  expect(draftProblem(emptyDraft())).toBe('name');
  expect(draftProblem({ ...emptyDraft(), name: '   ' })).toBe('name');
  expect(draftProblem({ ...emptyDraft(), name: 'Toast' })).toBe('ingredients');
  expect(draftProblem(draftFrom(thai))).toBeNull();
  expect(saveToast(true)).toBe('Saved to your recipes');
  expect(saveToast(false)).toBe('Saved');
});

test('recipe makes 1 to 12', () => {
  let d = { ...emptyDraft(), base: 1 };
  expect(stepBase(d, -1).base).toBe(1);
  d = { ...d, base: 12 };
  expect(stepBase(d, 1).base).toBe(12);
  expect(baseLabel(1)).toBe('Recipe makes 1 serving');
  expect(baseLabel(4)).toBe('Recipe makes 4 servings');
});

test('ingredient steppers: 50g, ½ jar, else 1, never below one step', () => {
  let d = draftFrom(thai); // chicken 350g, coconut 1 tin, paste ½ jar
  d = stepIngredient(d, 0, -1, CAT);
  d = stepIngredient(d, 1, 1, CAT);
  d = stepIngredient(d, 2, -1, CAT);
  expect(d.ings.slice(0, 3)).toEqual([{ k: 'chicken', q: 300 }, { k: 'coconut', q: 2 }, { k: 'paste', q: 0.5 }]);
  expect(ingredientCount(d)).toBe('6 items');
  expect(ingredientCount(removeIngredient(removeIngredient(removeIngredient(removeIngredient(removeIngredient(d, 0), 0), 0), 0), 0))).toBe('1 item');
});

test('an added ingredient starts at min(pack, 200) for weights, otherwise 1, and is not added twice', () => {
  let d = addIngredient(emptyDraft(), 'cheese', CAT); // 400g pack
  d = addIngredient(d, 'cremefraiche', CAT); // 200g pack
  d = addIngredient(d, 'tomatoes', CAT);
  d = addIngredient(d, 'tomatoes', CAT);
  d = addIngredient(d, 'unknown', CAT);
  expect(d.ings).toEqual([{ k: 'cheese', q: 200 }, { k: 'cremefraiche', q: 200 }, { k: 'tomatoes', q: 1 }]);
});

test('the ingredient sheet lists what is not already in the recipe, A to Z, matching the search', () => {
  const all = ingredientOptions(CAT, []);
  expect(all).toHaveLength(31);
  expect(all[0]).toEqual({ k: 'potatoes', name: 'Baby potatoes', aisle: 'Fruit & veg' });
  expect(ingredientOptions(CAT, thai.ings.map((i) => i.k))).toHaveLength(25);
  expect(ingredientOptions(CAT, [], ' CHICK ').map((o) => o.name)).toEqual(['Chicken stock pots', 'Chicken thighs, boneless']);
});

test('method steps: add, edit, reorder, remove; blanks are dropped on save', () => {
  let d = addStep(addStep(emptyDraft()));
  d = editStep(d, 0, 'First');
  d = editStep(d, 1, 'Second');
  d = moveStep(d, 1, -1);
  expect(d.steps).toEqual(['Second', 'First']);
  expect(moveStep(d, 0, -1)).toBe(d);
  expect(moveStep(d, 1, 1)).toBe(d);
  expect(removeStep(d, 0).steps).toEqual(['First']);
  expect(cleanSteps([' a ', '', '  ', 'b'])).toEqual(['a', 'b']);
});

test('unsaved-changes and no-match copy', () => {
  expect(unsavedTitle(draftFrom(thai))).toBe('Save changes to Thai green curry?');
  expect(unsavedTitle(emptyDraft())).toBe('Save changes to this recipe?');
  expect(unsavedLine(draftFrom(thai))).toBe('You have changes to Thai green curry that aren’t saved.');
  expect(unsavedLine(emptyDraft())).toBe('You have changes to a new recipe that aren’t saved.');
  expect(noRecipeMatch('katsu')).toBe('No recipes match “katsu”. Use New to add it.');
});
