import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { currentSaved, useCurrent } from '@/current/store';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { TonightPicker } from '@/features/current/TonightPicker';
import { MoveSheet } from '@/features/shared/MoveSheet';
import { PlanCalendar } from '@/features/plan/PlanCalendar';
import { UseBySheet } from '@/features/plan/UseBySheet';
import { useCalendar } from '@/plan/calendar';
import { swapDates } from '@/plan/days';
import { addDays, fromISODate, houseFood, planNeeds, recipeBook, shoppedNeeds, stockItems, toISODate } from '@/domain';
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
  await screen.findByRole('heading', { name: 'Stock' });
  for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) await act(() => usePlan.getState().answer(k, 'have'));
  await act(async () => press('Next: plan'));
  await screen.findByRole('heading', { name: 'Plan' });
  events = [];
}

describe('the Plan calendar (agreed, milestone 12)', () => {
  test('opens on the plan’s week; tapping a later day takes the plan to it', async () => {
    await daysStep();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Next week' })).toBeTruthy();
    expect(screen.getAllByText('Add a dinner')).toHaveLength(7);

    // The week after: not in the plan yet. Tapping Monday moves it there, as nothing else is planned, and opens the picker.
    await act(async () => press('Next week'));
    expect(screen.getByRole('heading', { name: '28 Dec–3 Jan' })).toBeTruthy();
    await act(async () => press('Monday 28 Dec: Add a dinner'));
    expect(usePlan.getState().week!.days).toHaveLength(1);
    expect(events).toContainEqual(['plan_dates_changed', { days: 1, starts_in: 13 }]);
    expect(screen.getByRole('heading', { name: 'Monday 28 Dec' })).toBeTruthy();
    await act(async () => press(/^Chicken fajitas/));
    expect(screen.getByRole('button', { name: /^Monday 28 Dec: Chicken fajitas, 25 min · for 2, Planned.*\. Change$/ })).toBeTruthy();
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
    expect(screen.getAllByText('Add a dinner')).toHaveLength(7);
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
    await act(async () => fireEvent.press(screen.getAllByRole('checkbox')[0]!));
    await act(async () => press(/^Finish shop · /));
    await act(async () => press('Finish shop'));
    await act(() => planSaved());
    expect(events).toContainEqual(['week_confirmed', { dinners: 2, items: expect.any(Number) }]);
    const done = (await demoBackend.loadAhead('2026-12-15')).find((x) => x.weekStart === '2026-12-22');
    expect(done!.week.days.map((d) => d.meal)).toEqual(['fajitas', null, 'thai']);
    // The next plan starts after it; the day between and the days before are still to plan.
    expect(usePlan.getState().week!.step).toBe(0);
  });

  test('a dinner on a day of a finished plan counts: the button isn’t stuck on "Add a dinner first"', async () => {
    await daysStep();
    // Everything else bought, so only the household items are left.
    await act(async () => useCurrent.getState().toggleTop('coconut'));
    await act(() => currentSaved());
    await act(async () => press('Previous week'));
    expect(screen.getByRole('button', { name: /^Next: shop · \d+ items$/ })).toBeEnabled();
    // Nothing at all to buy: planning's done.
    for (const r of usePlan.getState().regulars) if (usePlan.getState().week!.regularsOn[r.k]) await act(async () => usePlan.getState().toggleRegular(r.k));
    await act(async () => press('Done'));
    expect(events).toContainEqual(['planning_done', {}]);
  });

  test('after a shop, use-by dates are offered for fresh food left over, and can be skipped (agreed)', async () => {
    await daysStep();
    await act(async () => {
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('thai');
    });
    await act(async () => press(/^Next: shop · /));
    for (const i of recipeBook(useRecipes.getState().recipes).thai!.ings) await act(async () => usePlan.getState().tick(i.k));
    await act(async () => usePlan.getState().finish());
    const asked = usePlan.getState().askUseBy;
    expect(asked).toContain('pepper');
    expect(asked).not.toContain('rice'); // keeps
    expect(events).toContainEqual(['use_by_prompt_shown', { items: asked.length }]);
    await wrap(<UseBySheet />);
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    await act(async () => press(/^Mixed peppers/));
    await act(async () => press('Tomorrow'));
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'pepper')!.useBy).toBe('2026-12-16');
    await act(async () => press('Done'));
    expect(events).toContainEqual(['use_by_prompt_closed', { items: asked.length, dated: 1 }]);
    expect(usePlan.getState().askUseBy).toEqual([]);
  });

  test('ticking something a shopped dinner was missing is enough to finish', async () => {
    await daysStep();
    await act(async () => {
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('fajitas');
    });
    await act(async () => press(/^Next: shop · /));
    expect(screen.getByRole('button', { name: 'Tick what you’ve got first' })).toBeDisabled();
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Coconut milk/ })));
    await act(async () => press(/^Finish shop · /));
    // Most of it isn't got: it asks first, and nothing's finished until then.
    expect(screen.getByRole('heading', { name: /^Finish with \d+ items not got\?$/ })).toBeTruthy();
    expect(events).toContainEqual(['finish_shop_warned', { not_got: expect.any(Number) }]);
    await act(async () => press('Keep shopping'));
    expect(events.map(([e]) => e)).not.toContain('shop_finished');
    await act(async () => press(/^Finish shop · /));
    await act(async () => press('Finish shop'));
    await act(() => planSaved());
    expect(useToast.getState().text).toMatch(/^Shop finished\. \d+ items stay on your list\.$/);
    expect(useCurrent.getState().week!.topped).toEqual({ coconut: true });
  });

  test('this week: days shopped for are Shopped; past days are view only; a coming one can change', async () => {
    await daysStep();
    await act(async () => press('Previous week'));
    expect(screen.getByRole('heading', { name: 'This week' })).toBeTruthy();
    // Monday 14 Dec is past; Tuesday 15 Dec is today.
    expect(screen.getByRole('button', { name: 'Monday 14 Dec, Shopped' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tuesday 15 Dec, today, Part shopped' })).toBeTruthy();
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

describe('Coming up on Home (agreed: the next three dinners, view only)', () => {
  test('from any plan; tapping one opens its day in Plan', async () => {
    jest.useFakeTimers({ doNotFake: [...realTimers], now: new Date('2026-12-17T12:00:00Z') });
    await act(async () => {
      await usePlan.getState().load();
      usePlan.getState().openPicker(0);
      usePlan.getState().pick('fajitas');
      await planSaved();
    });
    await wrap(<HomeScreen />);
    await screen.findByText('Coming up');
    const rows = screen.getAllByRole('button', { name: /\. Open in Plan$/ }).map((r) => String(r.props.accessibilityLabel));
    // Friday has no meal needed, so it isn't a dinner; Monday's is in the plan being made.
    expect(rows).toEqual([expect.stringMatching(/^Sat 19 Dec: .*, Shopped\./), expect.stringMatching(/^Sun 20 Dec: .*, Shopped\./), 'Mon 21 Dec: Chicken fajitas, Planned. Open in Plan']);
    await press(/^Mon 21 Dec: Chicken fajitas/);
    expect(events).toContainEqual(['coming_up_opened', { days_ahead: 4 }]);
    expect(useCalendar.getState().showing).toBe('2026-12-21');
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
    // Nothing opens to edit on Home.
    expect(usePlan.getState().pickDay).toBeNull();
  });

  test('Plan opens at that day’s week', async () => {
    await act(async () => {
      await Promise.all([usePlan.getState().load(), useCurrent.getState().load()]);
      useCalendar.getState().show('2026-12-17');
    });
    await wrap(<PlanCalendar />);
    expect(await screen.findByRole('heading', { name: 'This week' })).toBeTruthy();
  });

  test('Open plan goes to Plan', async () => {
    await wrap(<HomeScreen />);
    await screen.findByText('Thai green curry');
    await act(async () => press('Open plan'));
    expect(mockNavigate).toHaveBeenCalledWith('/plan');
    expect(events).toContainEqual(['home_plan_opened', {}]);
  });
});

describe('changing a day that’s been shopped for (agreed)', () => {
  const start = async () => {
    await act(async () => {
      await Promise.all([usePlan.getState().load(), useCurrent.getState().load()]);
      useCalendar.getState().show('2026-12-17');
    });
    await wrap(
      <>
        <PlanCalendar />
        <MoveSheet />
      </>,
    );
    await act(async () => press(/^Thursday 17 Dec: Spaghetti bolognese/));
  };
  const settle = () =>
    act(async () => {
      await currentSaved();
      await planSaved();
    });

  test('clearing it says food’s been bought; it can still be cleared, and Undo restores it', async () => {
    await start();
    await act(async () => press(/^Not decided yet/));
    expect(screen.getByRole('heading', { name: 'You’ve already bought food for this' })).toBeTruthy();
    expect(screen.getByText(/^Spaghetti bolognese, Thu 17 Dec: .*\.$/)).toBeTruthy();
    expect(events).toContainEqual(['clear_shopped_warned', { items: expect.any(Number) }]);
    // Nothing's changed yet.
    expect(useCurrent.getState().week!.days[3]!.meal).toBe('bolognese');
    await act(async () => press('Clear the day The food stays in Stock'));
    await settle();
    expect(events).toContainEqual(['clear_shopped_chosen', { choice: 'clear' }]);
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Add a dinner/ })).toBeTruthy();
    expect(screen.getByText('2 days to plan')).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toMatchObject({ q: 500 });
    expect(usePlan.getState().week!.answers.mince).toBe('have');
    await act(async () => useToast.getState().runUndo());
    await settle();
    expect(screen.getByRole('button', { name: /^Thursday 17 Dec: Spaghetti bolognese/ })).toBeTruthy();
    expect(usePlan.getState().week!.stock.find((s) => s.k === 'mince')).toBeUndefined();
  });

  test('or a different dinner that uses the same food; what it needs goes on the Shop list', async () => {
    await start();
    await act(async () => press(/^Not decided yet/));
    await act(async () => press(/^Choose a different dinner/));
    const first = within(screen.getByLabelText('Dinners to choose from')).getAllByRole('button')[0]!;
    await act(async () => fireEvent.press(first));
    await settle();
    expect(events).toContainEqual(['clear_shopped_chosen', { choice: 'other' }]);
    const w = useCurrent.getState().week!;
    expect(w.days[3]!.meal).not.toBe('bolognese');
    expect(w.missed.length).toBeGreaterThan(1);
  });

  test('or moving it to a day with nothing planned: its food goes along, and only what’s missing is on the list', async () => {
    await start();
    await act(async () => press(/^Not decided yet/));
    await act(async () => press(/^Move it to another day/));
    await act(async () => press('Mon 21 Dec Nothing planned'));
    await settle();
    expect(useToast.getState().text).toBe('Spaghetti bolognese moved to Mon 21 Dec');
    expect(events).toContainEqual(['days_swapped', { from: 'clear', moved: true }]);
    expect(useCurrent.getState().week!.missed).not.toContain('mince');
    const p = usePlan.getState();
    const i = p.week!.days.findIndex((d) => d.meal === 'bolognese');
    expect(toISODate(addDays(fromISODate(p.weekStart), i))).toBe('2026-12-21');
    // Nothing to buy: it was all bought.
    expect(planNeeds({ days: p.week!.days, book: recipeBook(useRecipes.getState().recipes), pantry: houseFood({ items: stockItems(p.week!.stock, p.week!.extra), answers: p.week!.answers, days: p.week!.days, book: recipeBook(useRecipes.getState().recipes) } as never), ticked: {} })[i]).toEqual([]);
    expect(screen.getByText('1 day to plan')).toBeTruthy();

    await act(async () => useToast.getState().runUndo());
    await settle();
    expect(useCurrent.getState().week!.days[3]!.meal).toBe('bolognese');
    expect(usePlan.getState().week!.days.some((d) => d.meal)).toBe(false);
  });

  test('two shopped days swap; a missing ingredient stays on the list for its new day', async () => {
    await start();
    await act(async () => press(/^Swap with another day/));
    await act(async () => press('Tonight Swap with Thai green curry'));
    await settle();
    const w = useCurrent.getState().week!;
    expect([w.days[1]!.meal, w.days[3]!.meal]).toEqual(['bolognese', 'thai']);
    expect(w.missed).toContain('coconut');
    expect(useToast.getState().text).toBe('Swapped Thu 17 Dec and Tue 15 Dec');
    expect(events).toContainEqual(['days_swapped', { from: 'swap', moved: false }]);
    // Still needed for Thursday's curry, not tonight's bolognese.
    expect(shoppedNeeds(w, 3, w.days[3]!, recipeBook(useRecipes.getState().recipes))).toEqual(['coconut']);
    expect(shoppedNeeds(w, 1, w.days[1]!, recipeBook(useRecipes.getState().recipes))).toEqual([]);
    await act(async () => useToast.getState().runUndo());
    await settle();
    expect(useCurrent.getState().week!.days.map((d) => d.meal).slice(1, 4)).toEqual(['thai', 'salmon', 'bolognese']);
  });

  test('two planned days swap', async () => {
    await act(async () => {
      await Promise.all([usePlan.getState().load(), useCurrent.getState().load()]);
      const s = usePlan.getState();
      s.openPicker(0);
      s.pick('fajitas');
      s.openPicker(2);
      s.pick('thai');
      await planSaved();
      await swapDates('2026-12-21', '2026-12-23', 'swap');
    });
    expect(usePlan.getState().week!.days.map((d) => d.meal).slice(0, 3)).toEqual(['thai', null, 'fajitas']);
    await act(async () => useToast.getState().runUndo());
    expect(usePlan.getState().week!.days.map((d) => d.meal).slice(0, 3)).toEqual(['fajitas', null, 'thai']);
  });
});
