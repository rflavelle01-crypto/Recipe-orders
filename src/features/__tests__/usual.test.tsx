import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend, type Backend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { UsualScreen } from '@/features/usual/UsualScreen';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true, router: { navigate: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><UsualScreen /></SafeAreaProvider>);

beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  usePlan.getState().reset();
  useRecipes.getState().reset();
});

test('the usual week: seven rows, each one changeable (agreed, milestone 12)', async () => {
  await wrap();
  expect(screen.getByText('My setup')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Usual week' })).toBeTruthy();
  expect(screen.getByText('Your standard dinners. Tap a day to change it. Load them into a plan with Load usual.')).toBeTruthy();
  const list = await screen.findByLabelText('Usual week');
  expect(list.props.role).toBe('list');
  expect(screen.getByText('No meal needed')).toBeTruthy();
  expect(screen.getByText('Nothing to buy')).toBeTruthy();
  expect(screen.getAllByText(/^\d+ (min|hr).* · for \d+$/)).toHaveLength(6);
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) expect(screen.getByText(d)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Back to My setup' })).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /\. Change$/ })).toHaveLength(7);
});

test('changing a usual day and how many it’s for is kept', async () => {
  const events: [string, unknown][] = [];
  const off = onTrack((e, p) => events.push([e, p]));
  await wrap();
  await screen.findByLabelText('Usual week');
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Friday: No meal needed, .*\. Change$/ })));
  expect(screen.getByRole('heading', { name: 'Usual Friday' })).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Chicken fajitas/ })));
  expect(screen.getByRole('button', { name: /^Friday: Chicken fajitas, .*\. Change$/ })).toBeTruthy();
  await act(async () => fireEvent.press(within(screen.getByLabelText('Usually cooking for 2 people on Friday')).getByRole('button', { name: 'One more person' })));
  expect(screen.getByLabelText('Usually cooking for 3 people on Friday')).toBeTruthy();
  expect(events).toContainEqual(['usual_day_set', { weekday: 4, cleared: false }]);
  off();

  // Kept: a fresh load (as on another visit) shows it.
  usePlan.getState().reset();
  await act(() => usePlan.getState().load(true));
  expect(usePlan.getState().usual[4]).toEqual({ meal: 'fajitas', serves: 3 });
});

test('a failed load says so and retries', async () => {
  let fail = true;
  setBackend({ ...demoBackend, loadPlan: () => (fail ? Promise.reject(new Error('offline')) : demoBackend.loadPlan()) } as Backend);
  await wrap();
  expect(await screen.findByText('We couldn’t load your plan. Check your connection and try again.')).toBeTruthy();
  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No meal needed')).toBeTruthy();
});
