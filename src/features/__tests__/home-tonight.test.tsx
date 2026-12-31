import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { currentSaved, useCurrent } from '@/current/store';
import { setBackend, type Backend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { NOT_DECIDED, recipeBook, weekProgress } from '@/domain';
import { TonightPicker } from '@/features/current/TonightPicker';
import { MoveSheet } from '@/features/shared/MoveSheet';
import { HomeScreen } from '@/features/home/HomeScreen';
import { TonightScreen } from '@/features/tonight/TonightScreen';
import { useCalendar } from '@/plan/calendar';
import { usePlan } from '@/plan/store';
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
/** Tuesday 15 Dec 2026, midday in London. */
const TUESDAY = new Date('2026-12-15T12:00:00Z');
const setNow = (d: Date) => jest.useFakeTimers({ doNotFake: [...realTimers], now: d });

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (screenEl: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      {screenEl}
      <TonightPicker />
      <MoveSheet />
    </SafeAreaProvider>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  setNow(TUESDAY);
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

/** Home as the app shows it: this week and the plan loaded. */
async function home() {
  await act(async () => {
    await Promise.all([useCurrent.getState().load(), usePlan.getState().load()]);
  });
  await wrap(<HomeScreen />);
  await screen.findByRole('heading', { name: 'Plan ahead' });
}

describe('Home', () => {
  test('the Tonight card, with what was missed in the shop', async () => {
    await home();
    expect(screen.getByText('Tuesday 15 Dec')).toBeTruthy();
    expect(screen.getByText('Thai green curry')).toBeTruthy();
    expect(screen.getByText('30 min · For 2')).toBeTruthy();
    expect(screen.getByText('Missing coconut milk')).toBeTruthy();
    expect(screen.getByText('Ingredients and method')).toBeTruthy();
    await press(/^Tonight Thai green curry 30 min · For 2 Missing coconut milk Ingredients and method$/);
    expect(mockNavigate).toHaveBeenCalledWith('/tonight');
    expect(events).toContainEqual(['home_tonight_opened', {}]);
  });

  test('says a shop is needed for planned dinners, and opens it', async () => {
    await home();
    await press('Shop needed To buy: coconut milk');
    expect(mockNavigate).toHaveBeenCalledWith('/shop');
    expect(events).toContainEqual(['shop_needed_opened', { items: 1 }]);
  });

  test('the plan being made counts too, until everything’s ticked', async () => {
    await home();
    await act(async () => {
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('bolognese');
    });
    expect(screen.getByRole('button', { name: /^Shop needed To buy: coconut milk, .* and \d+ more$/ })).toBeTruthy();
    await act(async () => usePlan.getState().next(1));
    // The one shopping message: still there once the shop's started, until everything's ticked.
    expect(screen.getByRole('button', { name: /^Shop needed To buy: coconut milk, .* and \d+ more$/ })).toBeTruthy();
    await act(async () => {
      const s = usePlan.getState();
      for (const i of recipeBook(useRecipes.getState().recipes).bolognese!.ings) if (!usePlan.getState().week!.ticked[i.k]) s.tick(i.k);
    });
    expect(screen.getByRole('button', { name: 'Shop needed To buy: coconut milk' })).toBeTruthy();
  });

  test('ticking what was missed clears it from tonight and is kept', async () => {
    await home();
    await act(() => useCurrent.getState().toggleTop('coconut'));
    expect(screen.queryByText('Missing coconut milk')).toBeNull();
    expect(screen.queryByText('Shop needed')).toBeNull();
    await currentSaved();
    expect((await demoBackend.loadCurrent('2026-12-14'))?.week.topped).toEqual({ coconut: true });
  });

  test('a shop is only needed for items still needed from today on', async () => {
    setNow(new Date('2026-12-17T12:00:00Z'));
    await home();
    // Coconut milk was only for Tuesday's curry.
    expect(screen.queryByText('Shop needed')).toBeNull();
    expect(screen.getByText('Spaghetti bolognese')).toBeTruthy();
  });

  test('Plan ahead: only the next date with nothing planned, and the way in (agreed)', async () => {
    await home();
    // This week is all chosen, so the next date is Monday's, without its name.
    expect(screen.getByText('21 Dec')).toBeTruthy();
    expect(screen.queryByText(/to plan:/)).toBeNull();
    expect(screen.queryByText('Update stock take')).toBeNull();
    expect(screen.getByLabelText('1 of 6 dinners cooked')).toBeTruthy();
    expect(screen.getByLabelText(/^\d+ of \d+ items used$/)).toBeTruthy();
    await press('Start planning');
    expect(events).toContainEqual(['plan_ahead_tapped', { status: 'not_started', starts_in: 6 }]);
    expect(mockNavigate).toHaveBeenCalledWith('/stock');
    expect(usePlan.getState().guided).toBe(true);
    expect(useCalendar.getState().showing).toBe('2026-12-21'); // where Plan opens
  });

  test('Plan ahead: a cleared day is one to plan again', async () => {
    await home();
    await act(async () => {
      useCurrent.getState().openPicker(3);
      await useCurrent.getState().pick(NOT_DECIDED);
      await currentSaved();
    });
    expect(screen.getByText('17 Dec')).toBeTruthy();
  });

  test('Plan ahead: the button picks up where you were, and there’s always a next date', async () => {
    await home();
    await act(async () => {
      const s = usePlan.getState();
      for (const k of ['chorizo', 'penne', 'spinach', 'sourcream']) s.answer(k, 'have');
    });
    expect(screen.getByRole('button', { name: 'Continue planning' })).toBeTruthy();
    await act(async () => {
      const s = usePlan.getState();
      s.answer('tortillas', 'have');
      s.next();
    });
    await press('Continue planning');
    expect(mockNavigate).toHaveBeenLastCalledWith('/plan');
    await act(async () => {
      await usePlan.getState().loadUsual();
      usePlan.getState().next();
    });
    expect(screen.getByText('28 Dec')).toBeTruthy();
    // One shopping button: "Shop needed" (agreed).
    expect(screen.queryByRole('button', { name: 'Go shopping' })).toBeNull();
    await press(/^Shop needed/);
    expect(mockNavigate).toHaveBeenLastCalledWith('/shop');
  });

  test('a finished plan waits for its first day', async () => {
    // A plan finished early (from next Monday) doesn't replace this one on Home.
    await act(async () => {
      await usePlan.getState().load();
      await demoBackend.finishPlan('preview', { missed: [], carry: [], stock: [] });
    });
    await home();
    expect(screen.getByText('Thai green curry')).toBeTruthy();

    // On Monday it does: the finished plan was empty, so nothing is planned, tonight or after.
    setNow(new Date('2026-12-21T09:00:00Z'));
    await act(() => useCurrent.getState().load());
    expect(screen.getAllByText('Nothing planned')).toHaveLength(1);
    expect(screen.getByText('No dinners planned')).toBeTruthy();
    expect(screen.getByText('Choose tonight’s dinner')).toBeTruthy();
  });

  test('a "No meal needed" night says it was set on purpose', async () => {
    setNow(new Date('2026-12-18T12:00:00Z'));
    await home();
    expect(screen.getByText('No meal needed')).toBeTruthy();
    expect(screen.getByText('Set for tonight · Change')).toBeTruthy();
    await press(/^Tonight No meal needed Set for tonight · Change$/);
    expect(mockNavigate).toHaveBeenCalledWith('/tonight');
  });
});

describe('Tonight', () => {
  test('scaled ingredients, the missed-in-shop notice and the method', async () => {
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    await screen.findByText('Tonight · Tuesday 15 Dec');
    expect(screen.getByText('Thai green curry')).toBeTruthy();
    expect(screen.getByText('For 2 people')).toBeTruthy();
    expect(screen.getByText('Still to buy: Coconut milk')).toBeTruthy();
    expect(screen.getAllByText('To buy')).toHaveLength(1);
    expect(screen.getByText('350g')).toBeTruthy();
    expect(screen.getByText('Slice the chicken and pepper.')).toBeTruthy();

    // Topped up on Home: the flag goes.
    await act(() => useCurrent.getState().toggleTop('coconut'));
    expect(screen.queryByText('To buy')).toBeNull();
  });

  test('swapping tonight’s dinner, with Undo', async () => {
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    await screen.findByText('Thai green curry');
    await press('Swap');
    // The header's eyebrow and the sheet's title (prototype).
    expect(screen.getAllByText('Tonight · Tuesday 15 Dec')).toHaveLength(2);
    expect(screen.getByText('+ Add a new recipe for Tuesday')).toBeTruthy();
    await press(/^Spaghetti bolognese/);
    expect(screen.getByText('For 2 people')).toBeTruthy();
    expect(useToast.getState().text).toBe('Swapped: Tuesday is now Spaghetti bolognese · 6 to buy');
    expect(events).toContainEqual(['day_meal_set', { source: 'tonight', weekday: 1 }]);
    await currentSaved();
    expect((await demoBackend.loadCurrent('2026-12-14'))?.week.days[1]).toEqual({ meal: 'bolognese', serves: 2, was: 'thai' });

    await act(() => useToast.getState().runUndo());
    expect(screen.getByText('Thai green curry')).toBeTruthy();
  });

  test('no meal needed, and nothing planned', async () => {
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    await screen.findByText('Thai green curry');
    await press('Swap');
    await press(/^No meal needed/);
    // Food's been bought for it: said first, with what else could be done.
    expect(screen.getByRole('heading', { name: 'You’ve already bought food for this' })).toBeTruthy();
    expect(screen.getByText('Thai green curry')).toBeTruthy();
    await act(async () => press('No meal needed The food stays in Stock'));
    expect(screen.getByText('No meal needed tonight.')).toBeTruthy();
    expect(events).toContainEqual(['no_meal_set', { source: 'tonight', weekday: 1 }]);
    expect(screen.getByRole('button', { name: 'Swap tonight’s dinner' })).toBeTruthy();

    await act(() => useCurrent.setState({ week: { ...useCurrent.getState().week!, days: useCurrent.getState().week!.days.map((d, i) => (i === 1 ? { meal: null, serves: 2 } : d)) } }));
    expect(screen.getByText('Nothing planned for tonight.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose tonight’s dinner' })).toBeTruthy();
  });

  test('Cooked: tonight’s dinner marked made, with Undo (agreed, milestone 13)', async () => {
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    await screen.findByText('Thai green curry');
    expect(screen.getByRole('button', { name: 'Swap' })).toBeTruthy();
    await act(async () => press('Mark as cooked'));
    expect(useToast.getState().text).toBe('Cooked: Thai green curry');
    expect(screen.getByRole('button', { name: 'Cooked' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Swap' })).toBeDisabled();
    // How was it? Asked once it's cooked; tapping the same one again clears it (agreed).
    const rated = () => useRecipes.getState().recipes.find((r) => r.id === 'thai')?.rating;
    await act(async () => press('Not again'));
    await act(async () => press('Favourite'));
    expect(rated()).toBe('favourite');
    expect(events).toContainEqual(['recipe_rated', { rating: 'favourite', from: 'tonight' }]);
    expect((await demoBackend.loadKitchen()).recipes.find((r) => r.id === 'thai')?.rating).toBe('favourite');
    await act(async () => press('Favourite'));
    expect(rated()).toBeNull();
    expect(events).toContainEqual(['dinner_cooked', { weekday: 1 }]);
    await currentSaved();
    expect((await demoBackend.loadCurrent('2026-12-15'))?.week.cooked).toEqual({ 1: true });

    // Counts towards the plan so far on Home: Monday is past, Tuesday is cooked.
    const w = useCurrent.getState().week!;
    expect(weekProgress(w.days, recipeBook(useRecipes.getState().recipes), 1, w.cooked).dinnersCooked.value).toBe(2);

    await act(() => useToast.getState().runUndo());
    expect(screen.getByRole('button', { name: 'Mark as cooked' })).toBeTruthy();
    expect(events).toContainEqual(['dinner_uncooked', { weekday: 1 }]);
  });

  test('the picker suggests what you can make from your stock', async () => {
    await act(async () => {
      await useCurrent.getState().load();
      await usePlan.getState().load();
    });
    await wrap(<TonightScreen />);
    await screen.findByText('Thai green curry');
    await press('Swap');
    expect(screen.getByRole('heading', { name: 'From your stock' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'All recipes' })).toBeTruthy();
  });

  test('a recipe with no method', async () => {
    await act(async () => {
      await useCurrent.getState().load();
      const r = useRecipes.getState().recipes.find((x) => x.id === 'thai')!;
      useRecipes.setState({ recipes: useRecipes.getState().recipes.map((x) => (x === r ? { ...r, steps: [] } : x)) });
    });
    await wrap(<TonightScreen />);
    expect(await screen.findByText('No method saved')).toBeTruthy();
  });

  test('+ Add a new recipe puts it on tonight and comes back', async () => {
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    await screen.findByText('Thai green curry');
    await press('Swap');
    await press('+ Add a new recipe for Tuesday');
    expect(mockNavigate).toHaveBeenCalledWith('/recipes');
    expect(useRecipes.getState().returnTo).toEqual({ ctx: 'cur', day: 1 });
    await act(async () => {
      const r = useRecipes.getState();
      r.writeOwn();
      r.setName('Mushroom risotto');
      r.addIngredient('rice');
      await r.save();
    });
    await act(() => currentSaved());
    expect(screen.getByText('Mushroom risotto')).toBeTruthy();
    expect(useToast.getState().text).toBe('Saved and put on Tuesday');
    expect(mockNavigate).toHaveBeenLastCalledWith('/tonight');
  });
});

describe('no finished week this Monday', () => {
  test('Home shows nothing planned, and choosing tonight’s dinner starts the week', async () => {
    const started = jest.fn(demoBackend.startCurrent);
    const fresh: Backend = { ...demoBackend, loadCurrent: async () => null, startCurrent: (m) => started(m) };
    setBackend(fresh);
    await home();
    expect(screen.getByText('Nothing planned')).toBeTruthy();
    expect(screen.queryByText('Shop needed')).toBeNull();
    expect(screen.getByLabelText('0 of 0 dinners cooked')).toBeTruthy();
    await press(/^Tonight Nothing planned Choose tonight’s dinner$/);
    expect(screen.getByText('Tonight · Tuesday 15 Dec')).toBeTruthy();
    await act(async () => {
      await press(/^Chicken fajitas/);
    });
    expect(started).toHaveBeenCalledWith('2026-12-15');
    expect(screen.getByText('Chicken fajitas')).toBeTruthy();
    expect(useToast.getState().text).toBe('Swapped: Tuesday is now Chicken fajitas · 4 to buy');
  });

  test('if this week is still being planned, it goes to the Plan tab', async () => {
    setBackend({ ...demoBackend, loadCurrent: async () => null, startCurrent: async () => null });
    await act(() => useCurrent.getState().load());
    await act(() => useCurrent.getState().pick('thai'));
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
    expect(useCurrent.getState().week).toBeNull();
  });

  test('a week that fails to load says so and can try again', async () => {
    setBackend({ ...demoBackend, loadCurrent: async () => Promise.reject(new Error('offline')) });
    await act(() => useCurrent.getState().load());
    await wrap(<TonightScreen />);
    expect(screen.getByRole('alert')).toBeTruthy();
    setBackend(demoBackend);
    await press('Try again');
    expect(await screen.findByText('Thai green curry')).toBeTruthy();
  });
});
