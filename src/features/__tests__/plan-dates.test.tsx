import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { currentSaved, useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { TonightPicker } from '@/features/current/TonightPicker';
import { HomeScreen } from '@/features/home/HomeScreen';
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
  await wrap(<PlanScreen />);
  await screen.findByText("What's at home?");
  for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) await act(() => usePlan.getState().answer(k, 'have'));
  await act(async () => press('Next: plan your days'));
  await screen.findByText('Plan your days');
  events = [];
}

describe('plan any dates', () => {
  test('choosing the first day and how many days', async () => {
    await daysStep();
    expect(screen.getByText('Planning 21–27 Dec · step 2 of 4')).toBeTruthy();
    expect(screen.getByLabelText('Plan from Mon 21 Dec')).toBeTruthy();
    expect(screen.getByLabelText('Planning 7 days')).toBeTruthy();

    // Fewer days: the plan ends sooner.
    await act(async () => press('One day fewer'));
    await act(async () => press('One day fewer'));
    expect(await screen.findByText('Planning 21–25 Dec · step 2 of 4')).toBeTruthy();
    expect(events).toContainEqual(['plan_dates_changed', { days: 5, starts_in: 6 }]);

    // A day later: the dates move, the count stays.
    await act(async () => press('A day later'));
    expect(await screen.findByText('Planning 22–26 Dec · step 2 of 4')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Tuesday 22 Dec: / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Sunday 27 Dec: / })).toBeNull();
  });

  test('a plan can start today, not before; days already shopped say so', async () => {
    await daysStep();
    for (let i = 0; i < 6; i++) await act(async () => press('A day earlier'));
    expect(await screen.findByText('Planning 15–21 Dec · step 2 of 4')).toBeTruthy();
    expect(screen.getByLabelText('Plan from today')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'A day earlier' })).toBeDisabled();

    // Tuesday to Sunday were shopped in the sample week: they come in as bought.
    expect(screen.getAllByText('Shopped')).toHaveLength(6);
    const tue = /^Tuesday 15 Dec: Thai green curry, .*Shopped.*\. Change$/;
    expect(screen.getByRole('button', { name: tue })).toBeTruthy();

    // Changing one flags what was bought and now won't be used. Keeping it costs nothing.
    await act(async () => press(tue));
    await act(async () => press(/^Spaghetti bolognese/));
    expect(screen.getByText(/^Bought, now not used: .*coconut milk/)).toBeTruthy();
    expect(events).toContainEqual(['shopped_day_changed', { where: 'plan', freed: 1, top_up: 0 }]);
  });

  test('Save works on every step and goes Home', async () => {
    await daysStep();
    await act(async () => press('Save'));
    await act(() => planSaved());
    expect(mockNavigate).toHaveBeenCalledWith('/');
    expect(useToast.getState().text).toBe('Plan saved');
    expect(events).toContainEqual(['plan_saved', { step: 1 }]);
  });
});

describe('changing a day from Home', () => {
  test('coming days can change: what isn’t used goes to the stock take, what’s needed to the top-up list', async () => {
    await wrap(<HomeScreen />);
    await screen.findByText('Thai green curry');
    // Today is Tuesday: Wednesday to Sunday can still change.
    expect(screen.getByLabelText('Coming up')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Monday 14 Dec/ })).toBeNull();
    await act(async () => press(/^Thursday 17 Dec: Spaghetti bolognese\. Change$/));
    expect(screen.getByText('Thursday 17 Dec')).toBeTruthy();
    await act(async () => press(/^Halloumi wraps/));
    await act(() => currentSaved());

    expect(useToast.getState().text).toBe('Thursday: Halloumi wraps');
    expect(events).toContainEqual(['day_meal_set', { source: 'home', weekday: 3 }]);
    const changed = events.find(([e]) => e === 'shopped_day_changed')?.[1] as { freed: number; top_up: number };
    expect(changed.freed).toBeGreaterThan(0);
    expect(changed.top_up).toBeGreaterThan(0);

    // The mince goes to the next stock take, marked Have; the halloumi goes on the top-up list.
    const w = usePlan.getState().week!;
    expect(w.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500, note: 'Not used: Spaghetti bolognese' });
    expect(w.answers.mince).toBe('have');
    expect(useCurrent.getState().week!.missed).toContain('halloumi');

    // Undo puts it all back.
    await act(() => useToast.getState().runUndo());
    await act(() => currentSaved());
    expect(useCurrent.getState().week!.days[3]!.meal).toBe('bolognese');
    expect(useCurrent.getState().week!.missed).not.toContain('halloumi');
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toBeUndefined();
  });
});
