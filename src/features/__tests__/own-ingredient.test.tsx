import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { RecipesScreen } from '@/features/recipes/RecipesScreen';
import { useRecipes } from '@/recipes/store';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole('button', { name })));
const type = (label: string, text: string) => act(async () => fireEvent.changeText(screen.getByLabelText(label), text));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
  await render(<SafeAreaProvider initialMetrics={metrics}><RecipesScreen /></SafeAreaProvider>);
  await screen.findByText('8 recipes');
  await act(async () => {
    useRecipes.getState().openAdd();
    useRecipes.getState().writeOwn();
  });
  await press(/Add ingredient/);
});
afterEach(() => off());
const names = () => useRecipes.getState().draft!.ings.map((i) => useRecipes.getState().cat[i.k]!.label);

test('lardons and fresh cream are found (asked for)', async () => {
  expect(screen.getByText(/^Type to search all 4\d\d\.$/)).toBeTruthy();
  await type('Search ingredients', 'lardons');
  await press(/^Smoked bacon lardons/);
  await press(/Add ingredient/);
  await type('Search ingredients', 'fresh cream');
  await press(/^Double cream/);
  expect(names()).toEqual(['Smoked bacon lardons', 'Double cream']);
});

test('one that isn’t listed can be added, and is there next time', async () => {
  await type('Search ingredients', 'smoked tofu');
  await press('+ Add “smoked tofu”');
  expect(screen.getByLabelText('Name').props.value).toBe('Smoked tofu');
  await press('Meat & fish');
  await press('Grams');
  await type('Grams in a pack', '');
  await press('Add ingredient');
  expect(screen.getByText('Use a whole number from 1 to 10000.')).toBeTruthy();
  await type('Grams in a pack', '225');
  jest.spyOn(demoBackend, 'addIngredient').mockRejectedValueOnce(new Error('offline'));
  await press('Add ingredient');
  expect(screen.getByText('That didn’t save. Check your connection and try again.')).toBeTruthy();
  await press('Add ingredient');
  await waitFor(() => expect(names()).toEqual(['Smoked tofu']));
  expect(events).toContainEqual(['ingredient_created', { aisle: 'meat_fish', unit: 'g' }]);
  const { cat } = await demoBackend.loadKitchen();
  expect(Object.values(cat)).toContainEqual({ label: 'Smoked tofu', unit: 'g', aisle: 'Meat & fish', pack: 225, packLabel: '225g' });
});

test('a name already listed isn’t added twice', async () => {
  const add = jest.spyOn(demoBackend, 'addIngredient');
  add.mockClear();
  await type('Search ingredients', 'halloumi');
  expect(screen.queryByRole('button', { name: /^\+ Add “/ })).toBeNull();
  await type('Search ingredients', 'hallo');
  await press('+ Add “hallo”');
  await type('Name', 'Halloumi');
  await press('Add ingredient');
  expect(names()).toEqual(['Halloumi']);
  expect(add).not.toHaveBeenCalled();
});
