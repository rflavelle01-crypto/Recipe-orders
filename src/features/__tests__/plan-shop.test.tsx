import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, formatDay, formatRange, formatShort, mondayOf, todayIn, toISODate } from '@/domain';
import { PlanScreen } from '@/features/plan/PlanScreen';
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
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><PlanScreen /></SafeAreaProvider>);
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
  await act(() => {
    const s = usePlan.getState();
    for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
    s.next();
    s.loadUsual();
  });
  await press('Confirm · 22 items');
  await screen.findByRole('heading', { name: 'Shop' });
}

/** Tick everything except these ingredient keys, then finish the shop. */
async function gaps(leave: string[]) {
  await shop();
  const items = screen.getAllByRole('checkbox');
  for (const it of items) {
    const label = String(it.props.accessibilityLabel);
    if (!leave.some((name) => label.startsWith(name))) await fireEvent.press(it);
  }
  await press(/^Finish shop/);
  await screen.findByRole('heading', { name: 'Anything missing?' });
  events = [];
}

describe('step 3: shop', () => {
  test('modes, progress, aisles and ticking', async () => {
    await shop();
    expect(events).toContainEqual(['shop_started', { mode: 'store' }]);
    expect(screen.getByText(`Planning ${formatRange(monday, addDays(monday, 6))} · step 3 of 4`)).toBeTruthy();
    expect(screen.getByText('Tick as you shop')).toBeTruthy();
    expect(screen.getByText('0 of 22 got')).toBeTruthy();
    expect(screen.getByText('Tick each item as it goes in the trolley. Leave anything you can’t get.')).toBeTruthy();
    const aisles = screen.getAllByRole('heading').map((h) => String(h.props.children)).filter((t) => /^(Fruit|Meat|Bakery|Dairy|Cupboard|Regulars)/.test(t));
    expect(aisles).toEqual(['Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard', 'Regulars']);
    expect(screen.getAllByRole('checkbox').every((c) => c.props.accessibilityState.checked === false)).toBe(true);
    expect(screen.getByRole('button', { name: 'Finish shop · 22 not got' })).toBeTruthy();

    const milk = screen.getByRole('checkbox', { name: /^Semi-skimmed milk, Regular, 1 × 4 pints$/ });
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

describe('step 4: gaps', () => {
  test('everything got: every recipe is covered', async () => {
    await gaps([]);
    expect(screen.getByText('Every recipe is covered')).toBeTruthy();
    expect(screen.getByText(`Once you’re done, Home shows this plan from Mon ${formatShort(monday)}.`)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done · set the plan' })).toBeTruthy();
  });

  test('a missing ingredient: Buy later and Cook without resolve the card', async () => {
    await gaps(['Coconut milk']);
    expect(screen.getByText("These dinners are missing something you didn't get. Choose what to do with each one.")).toBeTruthy();
    expect(screen.getByText(`Tuesday ${formatShort(addDays(monday, 1))}`)).toBeTruthy();
    expect(screen.getByText('Missing: Coconut milk')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort 1 dinner to finish' })).toBeTruthy();

    const card = within(screen.getByLabelText('What to do about Thai green curry'));
    await fireEvent.press(card.getByRole('button', { name: 'Buy later' }));
    expect(screen.getByText('Added to the following week’s list')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done · set the plan' })).toBeTruthy();
    await fireEvent.press(card.getByRole('button', { name: 'Cook without' }));
    expect(screen.getByText('Cooking without it')).toBeTruthy();
    await fireEvent.press(card.getByRole('button', { name: 'Cook without' }));
    expect(screen.getByRole('button', { name: 'Sort 1 dinner to finish' })).toBeTruthy();
    expect(events.filter(([e]) => e === 'gap_resolved')).toEqual([
      ['gap_resolved', { choice: 'later' }],
      ['gap_resolved', { choice: 'without' }],
    ]);
  });

  test('Swap meal: what you’ve got first; the card stays, swapped; Undo puts it back', async () => {
    await gaps(['Coconut milk']);
    await fireEvent.press(within(screen.getByLabelText('What to do about Thai green curry')).getByRole('button', { name: 'Swap meal' }));
    expect(screen.getByText("Meals that need nothing you're missing are listed first.")).toBeTruthy();
    expect(screen.getAllByText('Uses only what you’ve got').length).toBeGreaterThan(0);
    await press(/Chicken fajitas/);
    expect(screen.getByText('Swapped in. Nothing missing now.')).toBeTruthy();
    expect(screen.getByText('Swapped')).toBeTruthy();
    // The list follows the dinners: a second fajitas night needs more soured cream than was bought,
    // so Monday's fajitas now has a card of its own (prototype behaviour).
    expect(screen.getByText('Missing: Soured cream')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort 1 dinner to finish' })).toBeTruthy();
    expect(events).toEqual(expect.arrayContaining([['day_meal_set', { source: 'gap', weekday: 1 }], ['gap_resolved', { choice: 'swapped' }]]));
    await act(() => useToast.getState().runUndo());
    expect(screen.getByText('Missing: Coconut milk')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort 1 dinner to finish' })).toBeTruthy();
  });

  test('Done · set the plan: the plan becomes this week and a fresh plan starts', async () => {
    await gaps(['Coconut milk']);
    await fireEvent.press(within(screen.getByLabelText('What to do about Thai green curry')).getByRole('button', { name: 'Buy later' }));
    await act(async () => {
      await press('Done · set the plan');
    });
    expect(mockNavigate).toHaveBeenCalledWith('/');
    // Home keeps this week until next Monday (agreed, milestone 6).
    expect(useToast.getState().text).toBe(`${formatRange(monday, addDays(monday, 6))} is set. Home shows it from ${formatDay(monday)}.`);
    expect(events).toContainEqual(['plan_finished', { dinners: 6, missed: 1, carried: 1 }]);

    const current = (await demoBackend.loadCurrent(toISODate(monday)))?.week;
    expect(current?.missed).toEqual(['coconut']);
    expect(current?.days[1]).toEqual({ meal: 'thai', serves: 2 });

    // The fresh plan: the week after, a stock take of leftovers, coconut milk carried over.
    await screen.findByText("What's at home?");
    expect(screen.getByText(`Planning ${formatRange(addDays(monday, 7), addDays(monday, 13))} · step 1 of 4`)).toBeTruthy();
    expect(screen.getByText('Carried over: Coconut milk. Already on the list.')).toBeTruthy();
    expect(screen.getAllByText(/ · Left after /).length).toBeGreaterThan(0);
    expect(usePlan.getState().week?.ticked).toEqual({});
    expect(usePlan.getState().week?.fixes).toEqual({});
  });
});
