import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { IdeasError } from '@/data/backend';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { DEMO_LINK_IMPORT } from '@/data/demoImports';
import { IdeasSheet } from '@/features/shared/IdeasSheet';
import { onlineIdeas } from '@/ideas/ready';
import { useIdeas } from '@/ideas/store';
import { planSaved, usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { PlanFlow } from '@/test/PlanFlow';
import { useToast } from '@/ui/toast';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useIsFocused: () => true,
  router: { navigate: (to: string) => mockNavigate(to) },
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PlanFlow />
      <IdeasSheet />
    </SafeAreaProvider>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  onlineIdeas.ready = true; // off in the app for now: idea-links.test.tsx
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  usePlan.getState().reset();
  useIdeas.getState().reset();
  useToast.getState().clear();
  mockNavigate.mockClear();
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

/** The Plan tab, with every stock item answered Have. */
async function planTab() {
  await wrap();
  await screen.findByRole('heading', { name: 'Stock' });
  for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) await act(() => usePlan.getState().answer(k, 'have'));
  await act(async () => press('Next: plan'));
  await screen.findByRole('heading', { name: 'Plan' });
  events = [];
}

test('ideas online from the picker: what you have goes in, a chosen idea is imported and goes on the day once saved', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await planTab();
  await act(async () => usePlan.getState().openPicker(1));
  await act(async () => press('Search for new ideas'));
  await act(async () => press('Something new'));
  // Only ingredient names are sent, most first.
  expect(find).toHaveBeenCalledWith(expect.arrayContaining(['Chorizo ring', 'Penne', 'Baby spinach']), expect.stringMatching(/^something new/));
  expect(screen.getByRole('heading', { name: /^Ideas for Tuesday/ })).toBeTruthy();
  expect(await screen.findByText('Chorizo and spinach pasta', {}, { timeout: 4000 })).toBeTruthy();
  expect(events).toContainEqual(['ideas_searched', { have: 5, wish: true, kind: 'new' }]);
  expect(events).toContainEqual(['ideas_shown', { count: 3 }]);

  await act(async () => press(/^Chorizo and spinach pasta, example\.com · 25 min/));
  expect(mockNavigate).toHaveBeenCalledWith('/recipes');
  expect(events).toContainEqual(['idea_chosen', { position: 0 }]);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 1000));
  });
  const r = useRecipes.getState();
  expect(r.draft?.name).toBe(DEMO_LINK_IMPORT.name);
  expect(r.returnTo).toEqual({ ctx: 'plan', day: 1 });
  expect(events).toContainEqual(['recipe_import_started', { method: 'link' }]);

  await act(async () => {
    await useRecipes.getState().save();
  });
  await act(() => planSaved());
  const meal = usePlan.getState().week!.days[1]!.meal!;
  expect(useRecipes.getState().recipes.find((x) => x.id === meal)?.name).toBe(DEMO_LINK_IMPORT.name);
  find.mockRestore();
});

test('what’s typed in the search box goes along as a wish', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await planTab();
  await act(async () => usePlan.getState().openPicker(2));
  await fireEvent.changeText(screen.getByLabelText('Search your recipes'), 'halloumi');
  await act(async () => press('Search for “halloumi” ideas'));
  expect(find).toHaveBeenCalledWith(expect.any(Array), 'halloumi');
  expect(screen.getByText('Dinners “halloumi”.')).toBeTruthy();
  find.mockRestore();
});

test('with nothing spare and nothing typed it still searches, and says why it can’t', async () => {
  const find = jest.fn(async (): Promise<never> => Promise.reject(new IdeasError('no_credit')));
  setBackend({ ...demoBackend, findIdeas: find });
  await planTab();
  await act(async () => void useIdeas.getState().open({ ctx: 'plan', day: 1 }, 'Tuesday', [], ''));
  expect(find).toHaveBeenCalledWith([], 'popular weeknight dinners');
  expect(await screen.findByText('Online ideas are paused: the Claude account is out of credit.')).toBeTruthy();
  expect(events).toContainEqual(['ideas_failed', { reason: 'no_credit' }]);
});

test('an error nobody expected shows its code', async () => {
  setBackend({ ...demoBackend, findIdeas: async () => Promise.reject(new IdeasError('unknown', 400)) });
  await planTab();
  await act(async () => void useIdeas.getState().open({ ctx: 'plan', day: 1 }, 'Tuesday', [], 'soup'));
  expect(await screen.findByText('We couldn’t look for ideas. Try again. (Error 400)')).toBeTruthy();
});

test('nothing found says so and can try again', async () => {
  let fail = true;
  setBackend({ ...demoBackend, findIdeas: async (have: string[], wish: string) => (fail ? Promise.reject(new IdeasError('nothing_found')) : demoBackend.findIdeas(have, wish)) });
  await planTab();
  await act(async () => usePlan.getState().openPicker(1));
  await act(async () => press('Search for new ideas'));
  await act(async () => press('Something new'));
  expect(await screen.findByText('No ideas found this time. Try again, or type what you fancy first.')).toBeTruthy();
  expect(events).toContainEqual(['ideas_failed', { reason: 'nothing_found' }]);
  fail = false;
  await act(async () => press('Try again'));
  expect(await screen.findByText('Chorizo and spinach pasta', {}, { timeout: 4000 })).toBeTruthy();
});
