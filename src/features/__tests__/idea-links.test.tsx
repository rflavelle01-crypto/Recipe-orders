import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { IdeasSheet } from '@/features/shared/IdeasSheet';
import { useIdeas } from '@/ideas/store';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { useSoon } from '@/soon/store';
import { PlanFlow } from '@/test/PlanFlow';
import { useToast } from '@/ui/toast';

const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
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
  open.mockClear();
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  useRecipes.getState().reset();
  usePlan.getState().reset();
  useIdeas.getState().reset();
  useSoon.getState().reset();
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

async function lookForTuesday(typed = '') {
  await planTab();
  await act(async () => usePlan.getState().openPicker(1));
  if (typed) await act(async () => fireEvent.changeText(screen.getByLabelText('Search your recipes'), typed));
  await act(async () => press(typed ? /^Search for “/ : 'Search for new ideas'));
}
const visit = (site: string) => act(async () => fireEvent.press(screen.getByRole('link', { name: `Search ${site}, opens in a new tab` })));

test('ideas come from other sites: what you have, something new, or like a dinner', async () => {
  const find = jest.spyOn(demoBackend, 'findIdeas');
  await lookForTuesday();
  expect(screen.getByLabelText('What to search for').props.value).toMatch(/^\w.* \w/);
  await act(async () => press('Something new'));
  await visit('Google');
  expect(open).toHaveBeenLastCalledWith('https://www.google.com/search?q=easy%20weeknight%20dinners%20recipe');
  expect(events).toContainEqual(['ideas_site_opened', { site: 'google' }]);
  await act(async () => press('Like Chicken fajitas'));
  await visit('BBC Good Food');
  expect(open).toHaveBeenLastCalledWith('https://www.bbcgoodfood.com/search?q=Chicken%20fajitas');
  expect(find).not.toHaveBeenCalled();
});

test('what was typed in the picker is what’s searched for', async () => {
  await lookForTuesday('halloumi');
  await visit('BBC Good Food');
  expect(open).toHaveBeenLastCalledWith('https://www.bbcgoodfood.com/search?q=halloumi');
});

test('a link you found is imported for that day', async () => {
  await lookForTuesday();
  await act(async () => press('Paste a recipe link'));
  expect(mockNavigate).toHaveBeenCalledWith('/recipes');
  expect(useIdeas.getState().visible).toBe(false);
  expect(useRecipes.getState()).toMatchObject({ sheet: 'link', importUrl: '', returnTo: { ctx: 'plan', day: 1 } });
});

test('online ideas are coming soon, and can be asked for once', async () => {
  await lookForTuesday();
  expect(screen.getByText('Coming soon')).toBeTruthy();
  const ask = jest.spyOn(demoBackend, 'requestFeature').mockRejectedValueOnce(new Error('offline'));
  await act(async () => press('Request ideas picked for you'));
  expect(screen.getByText('That didn’t send. Try again.')).toBeTruthy();
  await act(async () => press('Request ideas picked for you'));
  expect(ask).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Coming soon. You’ve asked for this.')).toBeTruthy();
  expect(events.filter(([e]) => e === 'feature_requested')).toEqual([['feature_requested', { feature: 'online_ideas' }]]);
  // Remembered next time.
  await act(async () => useIdeas.getState().close());
  await act(async () => useIdeas.getState().ask({ ctx: 'plan', day: 2 }, 'Wednesday', []));
  expect(screen.queryByRole('button', { name: 'Request ideas picked for you' })).toBeNull();
});
