import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { addDays, formatRange, formatShort, mondayOf, todayIn } from '@/domain';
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
const tuesday = `Tuesday ${formatShort(addDays(monday, 1))}`;
const friday = `Friday ${formatShort(addDays(monday, 4))}`;
const sunday = `Sunday ${formatShort(addDays(monday, 6))}`;
const mondayLabel = `Monday ${formatShort(monday)}`;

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

const names = () => events.map(([e]) => e);

async function stockTake() {
  await wrap();
  await screen.findByText("What's at home?");
}

/** Every stock item answered (Have, except the tortillas), then on to the Week step. */
async function weekStep() {
  await stockTake();
  for (const k of ['chorizo', 'penne', 'spinach', 'sourcream']) await act(() => usePlan.getState().answer(k, 'have'));
  await act(() => usePlan.getState().answer('tortillas', 'gone'));
  await press('Next: plan your days');
  await screen.findByText('Plan your days');
  events = [];
}

describe('step 1: stock take', () => {
  test('header, rows and the counter', async () => {
    await stockTake();
    expect(screen.getByText(`Planning ${formatRange(monday, addDays(monday, 6))}`)).toBeTruthy();
    expect(screen.getByText("Check what's left from this week, and add anything else in the cupboard. What you have comes off next week's list.")).toBeTruthy();
    expect(screen.getByText('5 to check')).toBeTruthy();
    expect(screen.getByText('225g · Unopened · pasta was skipped')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next · 5 to check' })).toBeDisabled?.();
  });

  test('Have and Gone toggle, and count down to "All checked"', async () => {
    await stockTake();
    const chorizo = within(screen.getByLabelText('Do you have the chorizo ring?'));
    await fireEvent.press(chorizo.getByRole('button', { name: 'Have' }));
    expect(screen.getByText('4 to check')).toBeTruthy();
    expect(names()).toEqual(['stock_take_started', 'stock_item_marked']);
    await fireEvent.press(chorizo.getByRole('button', { name: 'Have' }));
    expect(screen.getByText('5 to check')).toBeTruthy();
    for (const label of ['chorizo ring', 'penne', 'baby spinach', 'soured cream', 'tortilla wraps']) {
      await fireEvent.press(within(screen.getByLabelText(`Do you have the ${label}?`)).getByRole('button', { name: 'Gone' }));
    }
    expect(screen.getByText('All checked')).toBeTruthy();
    await press('Next: plan your days');
    expect(screen.getByText('Plan your days')).toBeTruthy();
    expect(events).toContainEqual(['stock_take_completed', { have: 0, gone: 5 }]);
  });

  test('adding something else you have', async () => {
    await stockTake();
    await press('+ Add something else you have');
    expect(screen.getByRole('heading', { name: 'Add to stock take' })).toBeTruthy();
    // Already listed: only its own row (milestone 13: tap it to change how much) is a Chorizo ring button.
    expect(screen.getAllByRole('button', { name: /Chorizo ring/ })).toHaveLength(1);
    await press(/Halloumi/);
    expect(screen.getByText('225g · Added by you')).toBeTruthy();
    expect(screen.getByText('5 to check')).toBeTruthy(); // added items start as Have
    expect(names()).toEqual(['stock_take_started', 'stock_item_added']);
  });

  test('Save keeps progress and goes Home', async () => {
    await stockTake();
    await press('Save');
    expect(mockNavigate).toHaveBeenCalledWith('/');
    expect(useToast.getState().text).toBe('Stock take saved');
    expect(events).toContainEqual(['stock_take_saved', { open_count: 5 }]);
  });

  test('answers and the step are kept', async () => {
    await weekStep();
    await act(() => planSaved());
    usePlan.getState().reset();
    resetDemoBackend();
    await act(() => usePlan.getState().load());
    expect(usePlan.getState().week?.step).toBe(1);
    expect(usePlan.getState().week?.answers.tortillas).toBe('gone');
  });
});

test('live stock: change how much is left, or used up (agreed, milestone 13)', async () => {
  await stockTake();
  await press(/^Chorizo ring, 225g .*Change how much$/);
  expect(screen.getByText('How much is left?')).toBeTruthy();
  await press('50g less');
  await press('50g less');
  expect(screen.getByLabelText('Chorizo ring: 125g left')).toBeTruthy();
  await act(async () => press('Save amount'));
  expect(screen.getByText(/^125g · /)).toBeTruthy();
  expect(usePlan.getState().week!.answers.chorizo).toBe('have');
  expect(events).toContainEqual(['stock_qty_changed', { up: false }]);

  await press(/^Penne, .*Change how much$/);
  await act(async () => press('Used up'));
  expect(usePlan.getState().week!.answers.penne).toBe('gone');

  // Kept.
  await act(() => planSaved());
  usePlan.getState().reset();
  resetDemoBackend();
  await act(() => usePlan.getState().load());
  expect(usePlan.getState().week!.stock.find((s) => s.k === 'chorizo')?.q).toBe(125);
});

describe('step 2: plan the week', () => {
  test('starts empty; picking a dinner, with Undo', async () => {
    await weekStep();
    expect(screen.getByText('Tap a day to add a dinner, or start from your usual week.')).toBeTruthy();
    expect(screen.getAllByText('Tap to add a dinner')).toHaveLength(7);
    expect(screen.getByRole('button', { name: 'Add a dinner first' })).toBeDisabled?.();
    // The calendar opens on the plan's week, with Confirmed and Planned tags (agreed, milestone 12).
    expect(screen.getByRole('heading', { name: 'Next week' })).toBeTruthy();
    expect(mockNavigate).toHaveBeenCalledWith('/plan');

    await press(`${tuesday}: Nothing planned, Tap to add a dinner`);
    expect(screen.getByRole('heading', { name: tuesday })).toBeTruthy();
    // From your stock first (agreed, milestone 11): the chorizo pasta has half its ingredients at home.
    expect(screen.getByRole('heading', { name: 'From your stock' })).toBeTruthy();
    expect(screen.getByText('Have 3 of 6 · need 3 things')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'All recipes' })).toBeTruthy();
    await press(/Chicken fajitas/);

    expect(useToast.getState().text).toBe('Tuesday: Chicken fajitas');
    expect(screen.getByRole('button', { name: new RegExp(`^${tuesday}: Chicken fajitas, 25 min.*\\. Change$`) })).toBeTruthy();
    expect(screen.getByText('Uses soured cream from home')).toBeTruthy();
    expect(screen.getByText('Tap a day to change it.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Confirm · \d+ items$/ })).toBeTruthy();
    expect(events).toContainEqual(['day_meal_set', { source: 'plan', weekday: 1 }]);

    await act(() => useToast.getState().runUndo());
    expect(screen.getAllByText('Tap to add a dinner')).toHaveLength(7);
  });

  test('people stepper runs from 1 to 8', async () => {
    await weekStep();
    await act(() => {
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('thai');
    });
    const group = within(screen.getByLabelText(`Cooking for 2 people on ${mondayLabel}`));
    await fireEvent.press(group.getByRole('button', { name: 'One fewer person' }));
    const one = within(screen.getByLabelText(`Cooking for 1 person on ${mondayLabel}`));
    expect(one.getByRole('button', { name: 'One fewer person' })).toBeDisabled?.();
    for (let i = 0; i < 9; i++) await fireEvent.press(screen.getByRole('button', { name: 'One more person' }));
    expect(screen.getByLabelText(`Cooking for 8 people on ${mondayLabel}`)).toBeTruthy();
    expect(events.filter(([e]) => e === 'serves_changed')).toHaveLength(8);
  });

  test('No meal needed', async () => {
    await weekStep();
    await press(`${friday}: Nothing planned, Tap to add a dinner`);
    expect(screen.getByText('eating out, away…')).toBeTruthy();
    await press(/No meal needed/);
    expect(useToast.getState().text).toBe('Friday: no meal needed');
    expect(screen.getByText('Nothing to buy')).toBeTruthy();
    expect(events).toContainEqual(['no_meal_set', { source: 'plan', weekday: 4 }]);
    // Still "Add a dinner first": no meal isn't a dinner.
    expect(screen.getByRole('button', { name: 'Add a dinner first' })).toBeTruthy();
    await press(`${friday}: No meal needed, Nothing to buy, Planned. Change`);
    expect(screen.queryByText('eating out, away…')).toBeNull();
  });

  test('Load usual week, with Undo only when it replaces something', async () => {
    await weekStep();
    await press('Load usual');
    expect(useToast.getState().text).toBe('Usual week loaded');
    expect(useToast.getState().undo).toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(`^${sunday}: Shepherd's pie, .*\\. Change$`) })).toBeTruthy();
    await press('Load usual');
    expect(useToast.getState().undo).not.toBeNull();
    expect(events.filter(([e]) => e === 'usual_week_loaded').map(([, p]) => p)).toEqual([{ replaced: false }, { replaced: true }]);
  });

  test('warns about stock no dinner uses', async () => {
    await weekStep();
    await act(() => {
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('fajitas');
    });
    expect(screen.getByText('Not used by any dinner yet: Chorizo ring, Penne and Baby spinach. Swap in a meal that uses it before it goes to waste.')).toBeTruthy();
    expect(events).toContainEqual(['unused_stock_warning_shown', { count: 3 }]);
  });

  test('regulars tick on and off', async () => {
    await weekStep();
    const milk = screen.getByRole('checkbox', { name: /Semi-skimmed milk/ });
    expect(milk.props.accessibilityState.checked).toBe(true);
    await fireEvent.press(milk);
    expect(screen.getByRole('checkbox', { name: /Semi-skimmed milk/ }).props.accessibilityState.checked).toBe(false);
    expect(events).toContainEqual(['regular_toggled', { on: false }]);
  });

  test('Confirm week moves on to the shop', async () => {
    await weekStep();
    await act(() => usePlan.getState().loadUsual());
    await press(/^Confirm · /);
    expect(mockNavigate).toHaveBeenLastCalledWith('/shop');
    expect(screen.getByRole('heading', { name: 'Shop' })).toBeTruthy();
    expect(events).toContainEqual(['week_confirmed', { dinners: 6, items: expect.any(Number) }]);
    // Back on the Plan tab, the button goes to the list it made.
    await act(() => usePlan.getState().goTo(1));
    expect(screen.getByText('Plan your days')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Go to shop · / })).toBeTruthy();
  });

  test('+ Add a new recipe puts it on that day once saved', async () => {
    await weekStep();
    await press(`${tuesday}: Nothing planned, Tap to add a dinner`);
    await press('+ Add a new recipe for Tuesday');
    expect(mockNavigate).toHaveBeenCalledWith('/recipes');
    const r = useRecipes.getState();
    expect(r.sheet).toBe('add');
    await act(async () => {
      r.writeOwn();
      useRecipes.getState().setName('Halloumi traybake');
      useRecipes.getState().addIngredient('halloumi');
      await useRecipes.getState().save();
    });
    expect(useToast.getState().text).toBe('Saved and put on Tuesday');
    expect(mockNavigate).toHaveBeenLastCalledWith('/plan');
    expect(screen.getByRole('button', { name: new RegExp(`^${tuesday}: Halloumi traybake, .*\\. Change$`) })).toBeTruthy();
    expect(useRecipes.getState().returnTo).toBeNull();
  });
});

test('a failed load offers to try again', async () => {
  let fail = true;
  setBackend({ ...demoBackend, loadPlan: () => (fail ? Promise.reject(new Error('x')) : demoBackend.loadPlan()) });
  await wrap();
  expect(await screen.findByText('We couldn’t load your plan. Check your connection and try again.')).toBeTruthy();
  fail = false;
  await press('Try again');
  expect(await screen.findByText("What's at home?")).toBeTruthy();
});
