import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { currentSaved, useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { TonightPicker } from '@/features/current/TonightPicker';
import { HomeScreen } from '@/features/home/HomeScreen';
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

// Only the clock is faked: timers and promises run as normal.
const realTimers = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;
/** Tuesday 15 Dec 2026, midday in London. The preview is living the sample week (Mon 14 Dec) and planning from Mon 21 Dec. */
const TUESDAY = new Date('2026-12-15T12:00:00Z');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      {el}
      <TonightPicker />
    </SafeAreaProvider>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: [...realTimers], now: TUESDAY });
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
afterEach(() => {
  off();
  jest.useRealTimers();
});

/** The Plan tab on the Days step. */
async function daysStep() {
  await wrap(<PlanFlow />);
  await screen.findByText("What's at home?");
  for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) await act(() => usePlan.getState().answer(k, 'have'));
  await act(async () => press('Next: plan your days'));
  await screen.findByText('Plan your days');
  events = [];
}

describe('the Plan calendar (agreed, milestone 12)', () => {
  test('opens on the plan’s week; tapping a later day takes the plan to it', async () => {
    await daysStep();
    expect(screen.getByText('Step 2 of 4')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Next week' })).toBeTruthy();
    expect(screen.getAllByText('Tap to add a dinner')).toHaveLength(7);

    // The week after: not in the plan yet. Tapping Monday makes it an 8-day plan and opens the picker.
    await act(async () => press('Next week'));
    expect(screen.getByRole('heading', { name: '28 Dec–3 Jan' })).toBeTruthy();
    await act(async () => press('Monday 28 Dec: Nothing planned, Tap to add a dinner'));
    expect(usePlan.getState().week!.days).toHaveLength(8);
    expect(events).toContainEqual(['plan_dates_changed', { days: 8, starts_in: 6 }]);
    expect(screen.getByRole('heading', { name: 'Monday 28 Dec' })).toBeTruthy();
    await act(async () => press(/^Chicken fajitas/));
    expect(screen.getByRole('button', { name: /^Monday 28 Dec: Chicken fajitas, 25 min, Planned.*\. Change$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Monday 28 Dec, Planned' })).toBeTruthy();
  });

  test('a planned day says what it still needs, and can go back to not decided', async () => {
    await daysStep();
    await act(async () => {
      usePlan.getState().openPicker(1);
      usePlan.getState().pick('fajitas');
    });
    expect(screen.getByRole('button', { name: /^Tuesday 22 Dec: Chicken fajitas, .*, Still need \d+ things\. Change$/ })).toBeTruthy();
    await act(async () => press(/^Tuesday 22 Dec: Chicken fajitas/));
    await act(async () => press(/^Not decided yet/));
    expect(useToast.getState().text).toBe('Tuesday: not decided yet');
    expect(usePlan.getState().week!.days[1]!.meal).toBeNull();
    expect(screen.getAllByText('Tap to add a dinner')).toHaveLength(7);
    await act(() => useToast.getState().runUndo());
    expect(usePlan.getState().week!.days[1]!.meal).toBe('fajitas');
  });

  test('finishing the shop drops empty days at either end', async () => {
    await daysStep();
    await act(async () => {
      usePlan.getState().openPicker(1);
      usePlan.getState().pick('fajitas');
    });
    await act(async () => {
      usePlan.getState().openPicker(3);
      usePlan.getState().pick('thai');
    });
    await act(async () => press(/^Next: shop · /));
    await act(async () => press(/^Finish shop · /));
    await act(() => planSaved());
    expect(usePlan.getState().weekStart).toBe('2026-12-22');
    expect(usePlan.getState().week!.days).toHaveLength(3);
    expect(mockNavigate).toHaveBeenLastCalledWith('/shop');
    expect(events).toContainEqual(['week_confirmed', { dinners: 2, items: expect.any(Number) }]);
    expect(usePlan.getState().week!.step).toBe(3);
  });

  test('this week: days shopped for are Shopped; past days are view only; a coming one can change', async () => {
    await daysStep();
    await act(async () => press('Previous week'));
    expect(screen.getByRole('heading', { name: 'This week' })).toBeTruthy();
    // Monday 14 Dec is past; Tuesday 15 Dec is today.
    expect(screen.getByRole('button', { name: 'Monday 14 Dec, Shopped' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tuesday 15 Dec, today, Shopped' })).toBeTruthy();
    expect(screen.getAllByText('Shopped').length).toBeGreaterThanOrEqual(7);

    // Changing one: what isn’t used goes to the next stock take, what’s needed to the top-up list.
    await act(async () => press(/^Thursday 17 Dec: Spaghetti bolognese, .*Shopped, All ingredients in\. Change$/));
    expect(screen.getByRole('heading', { name: 'Thursday 17 Dec' })).toBeTruthy();
    await act(async () => press(/^Halloumi wraps/));
    await act(() => planSaved());
    expect(useToast.getState().text).toBe('Swapped: Thursday is now Halloumi wraps · 4 to buy');
    const changed = events.find(([e]) => e === 'shopped_day_changed')?.[1] as { where: string; freed: number; top_up: number };
    expect(changed.where).toBe('plan');
    expect(changed.freed).toBeGreaterThan(0);
    expect(changed.top_up).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Halloumi wraps, .*Swapped, Still need .*\. Change$/ })).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500 });
  });

});

describe('changing a day from Home', () => {
  test('Coming up is tomorrow, from any plan: a saved plan day is Planned', async () => {
    // The plan being made starts Mon 21 Dec. Plan Monday and leave it there.
    await act(async () => {
      await usePlan.getState().load();
      const s = usePlan.getState();
      for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
      s.next();
      s.openPicker(0);
      s.pick('fajitas');
      await planSaved();
    });
    jest.useFakeTimers({ doNotFake: [...realTimers], now: new Date('2026-12-20T12:00:00Z') });
    await wrap(<HomeScreen />);
    expect(await screen.findByRole('button', { name: 'Tomorrow: Chicken fajitas, Planned. Change' })).toBeTruthy();

    // A planned day opens the Plan tab's picker for that day.
    await act(async () => press(/^Tomorrow: Chicken fajitas, Planned/));
    expect(usePlan.getState().pickDay).toBe(0);
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
  });

  test('Open plan goes to Plan; the days after tomorrow are there', async () => {
    await wrap(<HomeScreen />);
    await screen.findByText('Thai green curry');
    expect(screen.getByRole('button', { name: /^Tomorrow: .*, Shopped\. Change$/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Thursday 17 Dec/ })).toBeNull();
    await act(async () => press('Open plan'));
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
    expect(events).toContainEqual(['home_plan_opened', {}]);
  });

  test('nothing planned tomorrow: tapping it takes the plan to that day', async () => {
    jest.useFakeTimers({ doNotFake: [...realTimers], now: new Date('2026-12-20T12:00:00Z') });
    await wrap(<HomeScreen />);
    await act(async () => press('Tomorrow: Nothing planned. Choose'));
    expect(usePlan.getState().pickDay).toBe(0);
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
  });

  test('a shopped day can go back to not decided: its food goes to stock, and Undo restores it', async () => {
    jest.useFakeTimers({ doNotFake: [...realTimers], now: new Date('2026-12-16T12:00:00Z') });
    await wrap(<HomeScreen />);
    await screen.findByText('Salmon & potato traybake');
    await act(async () => press(/^Tomorrow: Spaghetti bolognese/));
    await act(async () => press(/^Not decided yet/));
    await act(() => currentSaved());
    expect(useToast.getState().text).toBe('Thursday: not decided yet');
    expect(events).toContainEqual(['day_cleared', { source: 'home', weekday: 3 }]);
    expect(screen.getByRole('button', { name: 'Tomorrow: Nothing planned. Choose' })).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500, note: 'Not used: Spaghetti bolognese' });
    // Nothing to clear now.
    await act(async () => press('Tomorrow: Nothing planned. Choose'));
    expect(screen.queryByRole('button', { name: /^Not decided yet/ })).toBeNull();
    await act(async () => useCurrent.getState().closePicker());

    await act(() => useToast.getState().runUndo());
    await act(() => currentSaved());
    expect(screen.getByRole('button', { name: 'Tomorrow: Spaghetti bolognese, Shopped. Change' })).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toBeUndefined();
  });

  test('coming days can change: what isn’t used goes to the stock take, what’s needed to the top-up list', async () => {
    jest.useFakeTimers({ doNotFake: [...realTimers], now: new Date('2026-12-16T12:00:00Z') });
    await wrap(<HomeScreen />);
    await screen.findByText('Salmon & potato traybake');
    // Today is Wednesday.
    expect(screen.getByLabelText('Coming up')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Monday 14 Dec/ })).toBeNull();
    await act(async () => press(/^Tomorrow: Spaghetti bolognese, Shopped\. Change$/));
    expect(screen.getByText('Thursday 17 Dec')).toBeTruthy();
    await act(async () => press(/^Halloumi wraps/));
    await act(() => currentSaved());

    expect(useToast.getState().text).toBe('Swapped: Thursday is now Halloumi wraps · 4 to buy');
    expect(events).toContainEqual(['day_meal_set', { source: 'home', weekday: 3 }]);
    const changed = events.find(([e]) => e === 'shopped_day_changed')?.[1] as { freed: number; top_up: number };
    expect(changed.freed).toBeGreaterThan(0);
    expect(changed.top_up).toBeGreaterThan(0);

    // The mince goes to the next stock take, marked Have; the halloumi goes on the top-up list.
    const w = usePlan.getState().week!;
    expect(w.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500, note: 'Not used: Spaghetti bolognese' });
    expect(w.answers.mince).toBe('have');
    expect(useCurrent.getState().week!.missed).toContain('halloumi');
    expect(screen.getByRole('button', { name: /^Tomorrow: Halloumi wraps, Swapped\. Change$/ })).toBeTruthy();

    // Undo puts it all back.
    await act(() => useToast.getState().runUndo());
    await act(() => currentSaved());
    expect(useCurrent.getState().week!.days[3]!.meal).toBe('bolognese');
    expect(screen.getByRole('button', { name: /^Tomorrow: Spaghetti bolognese, Shopped\. Change$/ })).toBeTruthy();
    expect(useCurrent.getState().week!.missed).not.toContain('halloumi');
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toBeUndefined();
  });
});
