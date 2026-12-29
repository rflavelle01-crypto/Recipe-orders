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
    await act(async () => press(/^Thursday 17 Dec: Spaghetti bolognese, .*Shopped\. Change$/));
    expect(screen.getByRole('heading', { name: 'Thursday 17 Dec' })).toBeTruthy();
    await act(async () => press(/^Halloumi wraps/));
    await act(() => planSaved());
    expect(useToast.getState().text).toBe('Swapped: Thursday is now Halloumi wraps · 4 to buy');
    const changed = events.find(([e]) => e === 'shopped_day_changed')?.[1] as { where: string; freed: number; top_up: number };
    expect(changed.where).toBe('plan');
    expect(changed.freed).toBeGreaterThan(0);
    expect(changed.top_up).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Halloumi wraps, .*Swapped\. Change$/ })).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500 });
  });

});

describe('changing a day from Home', () => {
  test('Coming up shows the next seven days from every plan: saved plan days as Planned (fix after milestone 14)', async () => {
    // The plan being made starts Mon 21 Dec. Plan Monday and Tuesday and leave it there.
    await act(async () => {
      await usePlan.getState().load();
      const s = usePlan.getState();
      for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
      s.next();
      s.openPicker(0);
      s.pick('fajitas');
      await planSaved();
    });
    await wrap(<HomeScreen />);
    await screen.findByText('Thai green curry');
    // Wed 16 to Sun 20 from this week (Shopped), then Mon 21 and Tue 22 from the plan.
    expect(screen.getByRole('button', { name: /^Wednesday 16 Dec: .*, Shopped\. Change$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Monday 21 Dec: Chicken fajitas, Planned\. Change$/ })).toBeTruthy();
    // Tuesday 22 Dec has nothing planned yet: not listed.
    expect(screen.queryByRole('button', { name: /^Tuesday 22 Dec/ })).toBeNull();

    // A planned day opens the Plan tab's picker for that day.
    await act(async () => press(/^Monday 21 Dec: Chicken fajitas, Planned/));
    expect(usePlan.getState().pickDay).toBe(0);
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
  });

  test('coming days can change: what isn’t used goes to the stock take, what’s needed to the top-up list', async () => {
    await wrap(<HomeScreen />);
    await screen.findByText('Thai green curry');
    // Today is Tuesday: Wednesday to Sunday can still change.
    expect(screen.getByLabelText('Coming up')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Monday 14 Dec/ })).toBeNull();
    await act(async () => press(/^Thursday 17 Dec: Spaghetti bolognese, Shopped\. Change$/));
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
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Halloumi wraps, Swapped\. Change$/ })).toBeTruthy();

    // Undo puts it all back.
    await act(() => useToast.getState().runUndo());
    await act(() => currentSaved());
    expect(useCurrent.getState().week!.days[3]!.meal).toBe('bolognese');
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Spaghetti bolognese, Shopped\. Change$/ })).toBeTruthy();
    expect(useCurrent.getState().week!.missed).not.toContain('halloumi');
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toBeUndefined();
  });
});
