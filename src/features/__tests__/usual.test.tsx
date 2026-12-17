import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBackend, type Backend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { UsualScreen } from '@/features/usual/UsualScreen';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><UsualScreen /></SafeAreaProvider>);

beforeEach(async () => {
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(demoBackend);
  usePlan.getState().reset();
  useRecipes.getState().reset();
});

test('the usual week: seven read-only rows, as in the prototype', async () => {
  await wrap();
  expect(screen.getByText('Your standards')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Usual week' })).toBeTruthy();
  expect(screen.getByText('Your standard dinners. Load them into a week from the Week step.')).toBeTruthy();
  const list = await screen.findByLabelText('Usual week');
  expect(list.props.role).toBe('list');
  expect(screen.getByText('No meal needed')).toBeTruthy();
  expect(screen.getByText('Nothing to buy')).toBeTruthy();
  expect(screen.getAllByText(/^\d+ (min|hr).* · for \d+$/)).toHaveLength(6);
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) expect(screen.getByText(d)).toBeTruthy();
  expect(screen.queryAllByRole('button')).toHaveLength(0); // nothing to edit in v1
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
