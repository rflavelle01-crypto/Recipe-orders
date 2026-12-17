import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend, type Backend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { RecipesScreen } from '@/features/recipes/RecipesScreen';
import { useRecipes } from '@/recipes/store';
import { useToast } from '@/ui/toast';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><RecipesScreen /></SafeAreaProvider>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  useToast.getState().clear();
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

async function ready() {
  await wrap();
  await screen.findByText('8 recipes');
}

test('the list: eyebrow, rows and search', async () => {
  await ready();
  expect(screen.getByRole('heading', { name: 'Recipes' })).toBeTruthy();
  expect(screen.getAllByText('25 min · makes 2 · 6 ingredients')).toHaveLength(2); // fajitas and chorizo pasta
  expect(screen.getByText('1 hr 15 · makes 4 · 5 ingredients')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'curry');
  expect(screen.getByText('Thai green curry')).toBeTruthy();
  expect(screen.queryByText('Chicken fajitas')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'katsu');
  expect(screen.getByText('No recipes match “katsu”. Use New to add it.')).toBeTruthy();
});

test('opening a recipe: no changes until you change something; Back returns to the list', async () => {
  await ready();
  await press(/Thai green curry/);
  expect(screen.getByText('Recipe')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Thai green curry' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'No changes' })).toBeDisabled?.();
  expect(screen.getByText('350g')).toBeTruthy();
  expect(screen.getByText('½ jar')).toBeTruthy();
  await press('More Chicken thighs, boneless');
  expect(screen.getByText('400g')).toBeTruthy();
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save recipe' })).toBeTruthy();
  await press('Less Chicken thighs, boneless');
  expect(screen.getByRole('button', { name: 'No changes' })).toBeTruthy();
  await press('Back to recipes');
  expect(await screen.findByText('8 recipes')).toBeTruthy();
});

test('editing and saving an existing recipe', async () => {
  await ready();
  await press(/Thai green curry/);
  await press('More servings');
  expect(screen.getByLabelText('Recipe makes 3 servings')).toBeTruthy();
  await press('Remove Limes');
  await press('Save recipe');
  expect(useToast.getState().text).toBe('Saved');
  expect(await screen.findByText('30 min · makes 3 · 5 ingredients')).toBeTruthy();
  expect(events).toContainEqual(['recipe_saved', { is_new: false, ingredients: 5, steps: 5 }]);
});

test('writing your own recipe: name and ingredient are required, then it is added last', async () => {
  await ready();
  await press('New');
  expect(screen.getByRole('heading', { name: 'Add a recipe' })).toBeTruthy();
  await press(/Write your own/);
  expect(events).toContainEqual(['recipe_import_started', { method: 'manual' }]);
  expect(screen.getByText('New recipe')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Untitled recipe' })).toBeTruthy();
  expect(screen.getByText('No ingredients yet. Add them so they land on your shopping list.')).toBeTruthy();

  await press('Save recipe');
  expect(screen.getByText('Give the recipe a name to save it.')).toBeTruthy();
  expect(screen.getByLabelText('Recipe name').props['aria-invalid']).toBe(true);

  await fireEvent.changeText(screen.getByLabelText('Recipe name'), "Nan's beef stew");
  expect(screen.queryByText('Give the recipe a name to save it.')).toBeNull();
  expect(screen.getByRole('heading', { name: "Nan's beef stew" })).toBeTruthy();
  await press('Save recipe');
  expect(useToast.getState().text).toBe('Add at least one ingredient to save');

  await press('+ Add ingredient');
  await fireEvent.changeText(screen.getByLabelText('Search ingredients'), 'mince');
  expect(screen.getByRole('heading', { name: 'Add ingredient' })).toBeTruthy();
  expect(screen.getByText('Lamb mince')).toBeTruthy();
  expect(screen.queryByText('Chopped tomatoes')).toBeNull();
  await fireEvent.press(screen.getByText('Beef mince 5% fat'));
  expect(screen.getByText('200g')).toBeTruthy();

  await press('Add step');
  await fireEvent.changeText(screen.getByLabelText('Step 1'), 'Brown the mince.');
  await press('Save recipe');
  expect(useToast.getState().text).toBe('Saved to your recipes');
  expect(await screen.findByText('9 recipes')).toBeTruthy();
  expect(screen.getByText("Nan's beef stew")).toBeTruthy();
  expect(screen.getByText(' · makes 2 · 1 ingredient')).toBeTruthy(); // no time yet: the prototype shows it blank
  expect(events).toContainEqual(['recipe_saved', { is_new: true, ingredients: 1, steps: 1 }]);
});

test('leaving with unsaved changes asks first: keep editing, discard, or save', async () => {
  await ready();
  await press(/Chicken fajitas/);
  await press('More servings');
  await press('Back to recipes');
  expect(screen.getByRole('heading', { name: 'Save changes to Chicken fajitas?' })).toBeTruthy();
  expect(screen.getByText('You have changes to Chicken fajitas that aren’t saved.')).toBeTruthy();

  await press('Keep editing');
  expect(screen.getByText('Unsaved changes')).toBeTruthy();

  await press('Back to recipes');
  await press('Discard changes');
  expect(await screen.findByText('8 recipes')).toBeTruthy();
  expect(events).toContainEqual(['recipe_discarded', { is_new: false }]);
  expect(screen.getAllByText('25 min · makes 2 · 6 ingredients')).toHaveLength(2);

  await press(/Chicken fajitas/);
  await press('More servings');
  await press('Back to recipes');
  await press('Save changes');
  expect(useToast.getState().text).toBe('Saved');
  expect(await screen.findByText('25 min · makes 3 · 6 ingredients')).toBeTruthy();
});

test('Discard in the action bar throws the changes away', async () => {
  await ready();
  await press(/Halloumi wraps/);
  await press('Remove Halloumi');
  await press('Discard');
  expect(await screen.findByText('8 recipes')).toBeTruthy();
  expect(events).toContainEqual(['recipe_discarded', { is_new: false }]);
});

test('a failed save keeps the draft and says so', async () => {
  const failing: Backend = { loadKitchen: demoBackend.loadKitchen, saveRecipe: () => Promise.reject(new Error('offline')) };
  setBackend(failing);
  await ready();
  await press(/Thai green curry/);
  await press('More servings');
  await act(async () => {
    await press('Save recipe');
  });
  expect(useToast.getState().text).toBe('Couldn’t save. Check your connection and try again.');
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
});

test('a failed load offers to try again', async () => {
  let fail = true;
  setBackend({ loadKitchen: () => (fail ? Promise.reject(new Error('x')) : demoBackend.loadKitchen()), saveRecipe: demoBackend.saveRecipe });
  await wrap();
  expect(await screen.findByText('We couldn’t load your recipes. Check your connection and try again.')).toBeTruthy();
  fail = false;
  await press('Try again');
  expect(await screen.findByText('8 recipes')).toBeTruthy();
});

// Last: it unmounts the screen by hand.
test('the draft lives in the store, so it survives the screen unmounting (a tab switch)', async () => {
  await ready();
  await press(/Spaghetti bolognese/);
  await press('More servings');
  screen.unmount();
  await wrap();
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
  expect(screen.getByLabelText('Recipe makes 3 servings')).toBeTruthy();
});
