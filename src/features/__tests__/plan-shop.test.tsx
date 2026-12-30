import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, mondayOf, todayIn, toISODate } from '@/domain';
import { PlanFlow } from '@/test/PlanFlow';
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
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><PlanFlow /></SafeAreaProvider>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const monday = addDays(mondayOf(todayIn()), 7);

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

/** The prototype's usual week, every leftover marked Have, default regulars: the 22-item list. */
async function shop() {
  await wrap();
  await screen.findByText("What's at home?");
  await act(async () => {
    const s = usePlan.getState();
    for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
    s.next();
    await s.loadUsual();
  });
  await press('Next: shop · 22 items');
  await screen.findByRole('heading', { name: 'Shop' });
}

/** Tick everything except these ingredient keys, then finish the shop. */
async function finish(leave: string[]) {
  await shop();
  const items = screen.getAllByRole('checkbox');
  for (const it of items) {
    const label = String(it.props.accessibilityLabel);
    if (!leave.some((name) => label.startsWith(name))) await fireEvent.press(it);
  }
  events = [];
  await act(async () => press(/^Finish shop/));
  await act(() => planSaved());
}

describe('step 3: shop', () => {
  test('modes, progress, aisles and ticking', async () => {
    await shop();
    expect(events).toContainEqual(['shop_started', { mode: 'store' }]);
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
    expect(screen.getByText('Tick as you shop')).toBeTruthy();
    expect(screen.getByText('0 of 22 got')).toBeTruthy();
    expect(screen.getByText('Tick each item as it goes in the trolley. Leave anything you can’t get.')).toBeTruthy();
    const aisles = screen.getAllByRole('heading').map((h) => String(h.props.children)).filter((t) => /^(Fruit|Meat|Bakery|Dairy|Cupboard|Household)/.test(t));
    expect(aisles).toEqual(['Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard', 'Household items']);
    expect(screen.getAllByRole('checkbox').every((c) => c.props.accessibilityState.checked === false)).toBe(true);
    expect(screen.getByRole('button', { name: 'Tick what you’ve got first' })).toBeDisabled();

    const milk = screen.getByRole('checkbox', { name: /^Semi-skimmed milk, Household item, 1 × 4 pints$/ });
    await fireEvent.press(milk);
    expect(screen.getByText('1 of 22 got')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /^Semi-skimmed milk/ }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Finish shop · 21 not got' })).toBeTruthy();
    expect(events).toContainEqual(['shop_item_ticked', { ticked: true }]);
  });

  test('Online is coming soon', async () => {
    await shop();
    await press(/^Online/);
    expect(useToast.getState().text).toBe('Online ordering is coming soon');
    expect(events).toContainEqual(['online_coming_soon_tapped', {}]);
  });

  test('ticks are kept', async () => {
    await shop();
    await fireEvent.press(screen.getByRole('checkbox', { name: /^Semi-skimmed milk/ }));
    await act(() => planSaved());
    usePlan.getState().reset();
    resetDemoBackend();
    await act(() => usePlan.getState().load());
    expect(usePlan.getState().week?.ticked).toEqual({ rg_milk: true });
  });
});

describe('finishing, at any time (agreed: was a fourth step, "Anything missing?")', () => {
  test('everything got: nothing is left on the list', async () => {
    await finish([]);
    expect(mockNavigate).toHaveBeenLastCalledWith('/');
    expect(useToast.getState().text).toBe('Shop finished');
    expect(events).toContainEqual(['shop_finished', { got: 22, not_got: 0 }]);
    expect(events).toContainEqual(['plan_finished', { dinners: 6, missed: 0, carried: 0 }]);
    const done = (await demoBackend.loadCurrent(toISODate(monday)))?.week;
    expect(done?.missed).toEqual([]);
    expect(done?.days[1]).toEqual({ meal: 'thai', serves: 2 });
  });

  test('what isn’t ticked stays on the Shop list, for the dinner waiting for it', async () => {
    await finish(['Coconut milk', 'Semi-skimmed milk']);
    expect(useToast.getState().text).toBe('Shop finished. 2 items stay on your list.');
    expect(events).toContainEqual(['plan_finished', { dinners: 6, missed: 1, carried: 0 }]);
    expect((await demoBackend.loadCurrent(toISODate(monday)))?.week.missed).toEqual(['coconut']);

    // A fresh plan, after the days just set, with a stock take of the leftovers.
    await screen.findByText("What's at home?");
    expect(usePlan.getState().weekStart).toBe(toISODate(addDays(monday, 7)));
    expect(screen.getAllByText(/ · Left after /).length).toBeGreaterThan(0);
    expect(usePlan.getState().week?.ticked).toEqual({});

    await act(async () => {
      await demoBackend.setStep(usePlan.getState().weekId, 2, 2);
      await usePlan.getState().load(true);
    });
    expect(await screen.findByRole('checkbox', { name: /^Coconut milk/ })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /^Semi-skimmed milk/ })).toBeTruthy();
  });

  test('household items alone: the ticked ones are bought, and no days are set', async () => {
    await wrap();
    await screen.findByText("What's at home?");
    await act(async () => {
      await demoBackend.setStep('preview', 2, 2);
      await usePlan.getState().load(true);
    });
    expect(screen.queryByRole('button', { name: /^(Finish shop|Tick what)/ })).toBeNull();
    await fireEvent.press(screen.getByRole('checkbox', { name: /^Semi-skimmed milk/ }));
    await act(async () => press(/^Finish shop/));
    await act(() => planSaved());
    expect(usePlan.getState().week?.ticked).toEqual({});
    expect(events.map(([e]) => e)).not.toContain('plan_finished');
  });
});
