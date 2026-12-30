import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, formatDay, todayIn, toISODate } from '@/domain';
import { HomeScreen } from '@/features/home/HomeScreen';
import { SuggestSheet } from '@/features/shared/SuggestSheet';
import { PlanCalendar } from '@/features/plan/PlanCalendar';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { StockScreen } from '@/features/stock/StockScreen';
import { useIdeas } from '@/ideas/store';
import { planSaved, usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { useSuggest } from '@/suggest/store';
import { useToast } from '@/ui/toast';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useIsFocused: () => true,
  router: { navigate: (to: string) => mockNavigate(to) },
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = async (ui: React.ReactElement) => {
  await act(async () => {
    await Promise.all([usePlan.getState().load(), useCurrent.getState().load()]);
  });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      {ui}
      <SuggestSheet />
    </SafeAreaProvider>,
  );
};
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const due = addDays(todayIn(), 2);

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  usePlan.getState().reset();
  useCurrent.getState().reset();
  useIdeas.getState().reset();
  useSuggest.getState().close();
  useToast.getState().clear();
  mockNavigate.mockClear();
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

test('Home, Use it up: the spinach is due, with a dinner for it, on a day before its date', async () => {
  await show(<HomeScreen />);
  expect(await screen.findByRole('heading', { name: 'Use it up' })).toBeTruthy();
  expect(screen.getByText(`Baby spinach · use by ${formatDay(due)}`)).toBeTruthy();
  await act(async () => press(/^Baby spinach · use by .* (Have|need)/));
  expect(screen.getByRole('heading', { name: 'Which day?' })).toBeTruthy();
  expect(screen.getByText(/^At home: .*spinach/)).toBeTruthy();
  // Tonight, tomorrow and the use-by date: nothing later.
  expect(screen.getByRole('button', { name: /^Tonight (Instead|No|Nothing)/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(`^${formatDay(due)} `) })).toBeTruthy();
  expect(screen.queryByRole('button', { name: new RegExp(`^${formatDay(addDays(due, 1))} `) })).toBeNull();
  expect(events).toContainEqual(['suggestion_opened', { kind: 'use_up', from: 'home' }]);
});

test('Home, Use it up: other ideas are looked up for that food alone', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await show(<HomeScreen />);
  await screen.findByRole('heading', { name: 'Use it up' });
  await act(async () => press('Explore other ideas'));
  expect(find).toHaveBeenLastCalledWith(['Baby spinach'], '');
  expect(events).toContainEqual(['suggestion_explored', { kind: 'use_up', from: 'home' }]);
});

test('Plan: one from your stock and one different; a chosen one goes on a day and its shopping joins the list', async () => {
  await show(<PlanCalendar />);
  expect(await screen.findByRole('heading', { name: 'Dinner ideas' })).toBeTruthy();
  expect(screen.getByText('Something different')).toBeTruthy();
  await act(async () => press(/^From your stock/));
  const start = usePlan.getState().weekStart;
  const recipeId = useSuggest.getState().open!.recipeId;
  const first = formatDay({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)), d: Number(start.slice(8)) });
  await act(async () => press(new RegExp(`^${first} Nothing planned`)));
  await act(() => planSaved());
  expect(usePlan.getState().week!.days[0]!.meal).toBe(recipeId);
  expect(useSuggest.getState().open).toBeNull();
  expect(screen.getByRole('button', { name: new RegExp(`Planned.*\\. Change$`) })).toBeTruthy();
  expect(events).toContainEqual(['suggestion_added', { kind: 'stock', from: 'plan' }]);
});

test('Plan: exploring looks for something like the idea; once saved, it asks which day', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await show(<PlanCalendar />);
  await screen.findByRole('heading', { name: 'Dinner ideas' });
  await act(async () => press('Explore more like this'));
  expect(find).toHaveBeenLastCalledWith(expect.arrayContaining(['Chorizo ring']), expect.stringMatching(/^something like /));
  expect(useIdeas.getState().rt).toEqual({ ctx: 'suggest', day: 0 });
  // A recipe saved for a suggestion.
  await act(async () => {
    useIdeas.getState().close();
    useRecipes.getState().openAddFor({ ctx: 'suggest', day: 0 });
    useRecipes.getState().writeOwn();
    useRecipes.getState().setName('Halloumi traybake');
    useRecipes.getState().addIngredient('halloumi');
    await useRecipes.getState().save();
  });
  expect(mockNavigate).toHaveBeenLastCalledWith('/plan');
  expect(screen.getByRole('heading', { name: 'Halloumi traybake' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Which day?' })).toBeTruthy();
});

test('Stock: a use-by date is set, shown and kept', async () => {
  usePlan.setState({ guided: true });
  await show(<StockScreen />);
  await act(async () => press(/^Chorizo ring, .*Change how much$/));
  expect(screen.getByRole('button', { name: 'No date' }).props.accessibilityState.selected ?? true).toBeTruthy();
  await act(async () => press('Tomorrow'));
  const tomorrow = addDays(todayIn(), 1);
  expect(screen.getByText(`225g · Use by ${formatDay(tomorrow)}`)).toBeTruthy();
  expect(events).toContainEqual(['use_by_set', { set: true }]);
  await act(() => planSaved());
  expect((await demoBackend.loadPlan()).week.stock.find((s) => s.k === 'chorizo')!.useBy).toBe(toISODate(tomorrow));
  await act(async () => press('No date'));
  expect(usePlan.getState().week!.stock.find((s) => s.k === 'chorizo')!.useBy).toBeUndefined();
});

test('Plan, choosing a dinner: one like your usual, one new, others on request, and more online', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await show(<PlanCalendar />);
  await act(async () => usePlan.getState().openPicker(0));
  expect(screen.getByRole('heading', { name: 'Suggested' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^New ideas online/ })).toBeNull();
  await press('More suggestions');
  expect(screen.getByRole('button', { name: /^New ideas online/ })).toBeTruthy();
  await act(async () => press(/^More like your usual, online/));
  expect(find).toHaveBeenLastCalledWith(expect.any(Array), expect.stringMatching(/^similar to /));
  expect(events).toContainEqual(['suggestion_explored', { kind: 'usual', from: 'picker' }]);
  await act(async () => {
    useIdeas.getState().close();
    usePlan.getState().openPicker(0);
  });
  await act(async () => press(/^Something new /));
  expect(usePlan.getState().week!.days[0]!.meal).toBeTruthy();
  expect(events).toContainEqual(['suggestion_added', { kind: expect.stringMatching(/usual|new/), from: 'picker' }]);
  // Typing a search hides them.
  await act(async () => usePlan.getState().openPicker(1));
  await fireEvent.changeText(screen.getByLabelText('Search your recipes'), 'thai');
  expect(screen.queryByRole('heading', { name: 'Suggested' })).toBeNull();
});

test('Shop has no dinner ideas; what tonight and tomorrow need comes first', async () => {
  const day = { meal: 'halloumi', serves: 2 };
  setBackend({ ...demoBackend, loadAhead: async () => [], loadCurrent: async () => ({ weekId: 'w', weekStart: toISODate(todayIn()), week: { days: [day, { meal: null, serves: 2 }], missed: ['halloumi'], topped: {} } }) });
  await show(<ShopScreen />);
  expect(await screen.findByRole('heading', { name: 'Buy first: for tonight and tomorrow' })).toBeTruthy();
  expect(screen.getAllByRole('checkbox', { name: /^Halloumi/ })).toHaveLength(1);
  expect(events).toContainEqual(['buy_first_shown', { items: 1 }]);
  expect(screen.queryByRole('heading', { name: 'Dinner ideas' })).toBeNull();
});

test('Stock on its own is a quick check; Show all has everything', async () => {
  usePlan.setState({ guided: false });
  setBackend({ ...demoBackend, loadAhead: async () => [], loadCurrent: async () => null });
  await show(<StockScreen />);
  // The spinach is due in two days; no dinner is planned.
  expect(await screen.findByRole('button', { name: /^Baby spinach, .*Change how much$/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Penne, / })).toBeNull();
  expect(events).toContainEqual(['stock_quick_check_shown', { items: 1 }]);
  await press('Show all 5 items');
  expect(screen.getByRole('button', { name: /^Penne, / })).toBeTruthy();
  expect(events).toContainEqual(['stock_all_shown', { items: 5 }]);
  await press('Show the quick check');
  expect(screen.queryByRole('button', { name: /^Penne, / })).toBeNull();
});
