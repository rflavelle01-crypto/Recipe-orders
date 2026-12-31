import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, formatDay, todayIn, toISODate } from '@/domain';
import { HomeScreen } from '@/features/home/HomeScreen';
import { IdeasSheet } from '@/features/shared/IdeasSheet';
import { SuggestSheet } from '@/features/shared/SuggestSheet';
import { PlanCalendar } from '@/features/plan/PlanCalendar';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { StockScreen } from '@/features/stock/StockScreen';
import { onlineIdeas } from '@/ideas/ready';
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
// Only the clock is faked. A Tuesday: what the sample week uses up depends on the day.
const realTimers = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;
const TUESDAY = new Date('2026-12-15T12:00:00Z');
const due = { y: 2026, m: 12, d: 17 };

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  onlineIdeas.ready = true; // off in the app for now: idea-links.test.tsx
  jest.useFakeTimers({ doNotFake: [...realTimers], now: TUESDAY });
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
afterEach(() => {
  off();
  jest.useRealTimers();
});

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

test('a recipe saved from an idea online asks which day', async () => {
  await show(<PlanCalendar />);
  await screen.findByRole('heading', { name: 'Plan' });
  // Ideas are in the dinner picker now (agreed).
  expect(screen.queryByRole('heading', { name: 'Dinner ideas' })).toBeNull();
  await act(async () => {
    useSuggest.getState().explore('web', 'plan', ['Chorizo ring'], '');
    useIdeas.getState().close();
    useRecipes.getState().openAddFor({ ctx: 'suggest', day: 0 });
    useRecipes.getState().writeOwn();
    useRecipes.getState().setName('Halloumi traybake');
    useRecipes.getState().addIngredient('halloumi');
    await useRecipes.getState().save();
  });
  expect(mockNavigate).toHaveBeenLastCalledWith('/plan');
  expect(screen.getByRole('heading', { name: 'Halloumi traybake' })).toBeTruthy();
  const start = usePlan.getState().weekStart;
  const first = formatDay({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)), d: Number(start.slice(8)) });
  await act(async () => press(new RegExp(`^${first} Nothing planned`)));
  await act(() => planSaved());
  expect(usePlan.getState().week!.days[0]!.meal).toBeTruthy();
  expect(events).toContainEqual(['suggestion_added', { kind: 'web', from: 'plan' }]);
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

test('choosing a dinner: one from stock, then search for new ideas: something new, or like a dinner (agreed)', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await show(
    <>
      <PlanCalendar />
      <IdeasSheet />
    </>,
  );
  await act(async () => usePlan.getState().openPicker(0));
  expect(screen.getByRole('heading', { name: 'From your stock' })).toBeTruthy();
  expect(screen.getAllByText(/^Have \d/)).toHaveLength(1);
  expect(screen.queryByRole('heading', { name: 'Dinner ideas' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'More ideas' })).toBeNull();
  find.mockClear();
  await act(async () => press('Search for new ideas'));
  // Nothing's looked for until you choose.
  expect(find).not.toHaveBeenCalled();
  expect(events).toContainEqual(['ideas_opened', {}]);
  await act(async () => press('Something new'));
  expect(find).toHaveBeenLastCalledWith(expect.any(Array), expect.stringMatching(/^something new, unlike /));
  await act(async () => press(await screen.findByRole('button', { name: 'Search for something else' }, { timeout: 4000 }).then(() => 'Search for something else')));
  await act(async () => press('Something like Chicken fajitas'));
  expect(find).toHaveBeenLastCalledWith(expect.any(Array), 'dinners like Chicken fajitas, but not Chicken fajitas itself');
  expect(screen.getByText('Like Chicken fajitas')).toBeTruthy();
  expect(events).toContainEqual(['ideas_searched', { have: expect.any(Number), wish: true, kind: 'like' }]);
});

test('Shop has no dinner ideas; what tonight and tomorrow need comes first', async () => {
  const day = { meal: 'halloumi', serves: 2 };
  setBackend({ ...demoBackend, loadAhead: async () => [], loadCurrent: async () => ({ weekId: 'w', weekStart: toISODate(todayIn()), week: { days: [day, { meal: null, serves: 2 }], missed: ['halloumi'], topped: {} } }) });
  await show(<ShopScreen />);
  expect(await screen.findByRole('heading', { name: 'Buy first' })).toBeTruthy();
  expect(screen.getAllByRole('checkbox', { name: /^Halloumi/ })).toHaveLength(1);
  expect(events).toContainEqual(['buy_first_shown', { items: 1 }]);
  expect(screen.queryByRole('heading', { name: 'Dinner ideas' })).toBeNull();
});

test('Stock always lists everything, dated food first', async () => {
  usePlan.setState({ guided: false });
  await show(<StockScreen />);
  expect(await screen.findByRole('heading', { name: 'Use by' })).toBeTruthy();
  const rows = screen.getAllByRole('checkbox').map((x) => x.props.accessibilityLabel);
  expect(rows).toHaveLength(5);
  expect(rows[0]).toBe('Baby spinach is there');
  expect(screen.queryByText(/^Show all/)).toBeNull();
  expect(events).toContainEqual(['stock_use_by_shown', { items: 1 }]);
});
