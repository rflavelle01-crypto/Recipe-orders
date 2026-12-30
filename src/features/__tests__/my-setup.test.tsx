import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import type { CurrentData } from '@/data/backend';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, todayIn, toISODate } from '@/domain';
import { HouseholdItemsScreen } from '@/features/setup/HouseholdItemsScreen';
import { SetupScreen } from '@/features/setup/SetupScreen';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { planSaved, usePlan } from '@/plan/store';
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
  useCurrent.getState().reset();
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
  await act(async () => press('Close'));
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

test('Shop with no dinners planned points to the Plan tab', async () => {
  setBackend({ ...demoBackend, loadCurrent: async () => null });
  await wrap(<ShopScreen />);
  expect(await screen.findByText('Add dinners to your plan and what they need shows up here.')).toBeTruthy();
  await press('Go to Plan');
  expect(mockNavigate).toHaveBeenCalledWith('/plan');
});

test('Shop lists what this week’s dinners still need, with the household items (milestones 15 and 17)', async () => {
  const thai = { meal: 'thai', serves: 2 };
  const current: CurrentData = { weekId: 'w', weekStart: toISODate(todayIn()), week: { days: [thai], missed: ['coconut'], topped: {} } };
  const setTopped = jest.fn(async () => {});
  setBackend({ ...demoBackend, loadCurrent: async () => current, setTopped });
  await wrap(<ShopScreen />);
  expect(await screen.findByText('0 of 4 got')).toBeTruthy();
  await act(async () => {
    await fireEvent.press(screen.getByRole('checkbox', { name: /For tonight/ }));
  });
  expect(screen.getByText('1 of 4 got')).toBeTruthy();
  expect(setTopped).toHaveBeenCalledWith('w', 'coconut', true);
});

test('Shop includes confirmed plans that start later (milestone 16)', async () => {
  const later: CurrentData = { weekId: 'later', weekStart: toISODate(addDays(todayIn(), 3)), week: { days: [{ meal: 'thai', serves: 2 }], missed: ['coconut'], topped: {} } };
  const setTopped = jest.fn(async () => {});
  setBackend({ ...demoBackend, loadCurrent: async () => null, loadAhead: async () => [later], setTopped });
  await wrap(<ShopScreen />);
  expect(await screen.findByText('0 of 4 got')).toBeTruthy();
  await act(async () => {
    await fireEvent.press(screen.getByRole('checkbox', { name: /For \w{3} \d+ \w{3}/ }));
  });
  expect(screen.getByText('1 of 4 got')).toBeTruthy();
  expect(setTopped).toHaveBeenCalledWith('later', 'coconut', true);
});

test('on the tabs themselves nothing is in order: shop without a stock take or anything confirmed (agreed, milestone 17)', async () => {
  await act(async () => {
    await Promise.all([useRecipes.getState().load(), usePlan.getState().load()]);
    usePlan.getState().openPicker(0);
    usePlan.getState().pick('fajitas');
  });
  await wrap(<ShopScreen />);
  // The list is there straight away; the stock take was never done.
  expect(await screen.findByText(/^Shopping for /)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull();
  expect(usePlan.getState().week!.stepMax).toBe(0);
  await act(async () => {
    await fireEvent.press(screen.getAllByRole('checkbox')[0]!);
  });
  // The first tick starts the shop.
  expect(usePlan.getState().week!.stepMax).toBe(2);
  expect(events).toContainEqual(['shop_started', { mode: 'store' }]);
  await act(async () => press(/^Finish shop · /));
  await act(async () => press('Finish shop'));
  await act(() => planSaved());
  expect(mockNavigate).toHaveBeenLastCalledWith('/');
  expect(useToast.getState().text).toMatch(/^Shop finished\. \d+ items stay on your list\.$/);
});
