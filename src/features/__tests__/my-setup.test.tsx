import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { HouseholdItemsScreen } from '@/features/setup/HouseholdItemsScreen';
import { SetupScreen } from '@/features/setup/SetupScreen';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { useToast } from '@/ui/toast';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useIsFocused: () => true,
  router: { navigate: (to: string) => mockNavigate(to) },
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  usePlan.getState().reset();
  useToast.getState().clear();
  mockNavigate.mockClear();
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

test('My setup: recipes, household items and the usual week', async () => {
  await wrap(<SetupScreen />);
  expect(screen.getByRole('heading', { name: 'My setup' })).toBeTruthy();
  expect(await screen.findByText(/^\d+ items · \d+ on every shop$/)).toBeTruthy();
  await press(/^Recipes/);
  expect(mockNavigate).toHaveBeenLastCalledWith('/recipes');
  await press(/^Household items/);
  expect(mockNavigate).toHaveBeenLastCalledWith('/items');
  await press(/^Usual week/);
  expect(mockNavigate).toHaveBeenLastCalledWith('/usual');
});

test('household items: add your own, change one, take one off every shop, remove one', async () => {
  await wrap(<HouseholdItemsScreen />);
  const milk = await screen.findByRole('checkbox', { name: 'Semi-skimmed milk: on every shop' });
  expect(milk.props.accessibilityState.checked).toBe(true);

  // Add your own: on every shop, so on this plan's list too.
  await press('Add an item');
  expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Coffee');
  await fireEvent.changeText(screen.getByLabelText('How much'), '1 jar');
  await act(async () => press('Add'));
  expect(useToast.getState().text).toBe('Coffee added');
  expect(screen.getByRole('button', { name: 'Coffee, 1 jar. Change' })).toBeTruthy();
  const coffee = usePlan.getState().regulars.find((r) => r.label === 'Coffee')!;
  expect(usePlan.getState().week!.regularsOn[coffee.k]).toBe(true);
  expect(events).toContainEqual(['household_item_saved', { is_new: true, on: true }]);

  // How much changes.
  await press('Coffee, 1 jar. Change');
  await fireEvent.changeText(screen.getByLabelText('How much'), '2 jars');
  await act(async () => press('Save'));
  expect(screen.getByRole('button', { name: 'Coffee, 2 jars. Change' })).toBeTruthy();

  // Off every shop.
  await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: 'Semi-skimmed milk: on every shop' })));
  expect(screen.getByRole('checkbox', { name: 'Semi-skimmed milk: on every shop' }).props.accessibilityState.checked).toBe(false);

  // Removed.
  await press('Coffee, 2 jars. Change');
  await act(async () => press('Remove'));
  expect(screen.queryByRole('button', { name: /^Coffee/ })).toBeNull();
  expect(events).toContainEqual(['household_item_deleted', {}]);

  // Kept for next time.
  usePlan.getState().reset();
  await act(() => usePlan.getState().load(true));
  expect(usePlan.getState().regulars.find((r) => r.label === 'Semi-skimmed milk')?.on).toBe(false);
  expect(usePlan.getState().regulars.find((r) => r.label === 'Coffee')).toBeUndefined();
});

test('Shop before the plan is confirmed points to the Plan tab', async () => {
  await wrap(<ShopScreen />);
  expect(await screen.findByText('Confirm your plan to make the shopping list.')).toBeTruthy();
  await press('Go to Plan');
  expect(mockNavigate).toHaveBeenCalledWith('/plan');
});
