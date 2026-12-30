import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { useSession } from '@/auth/session';
import { useCurrent } from '@/current/store';
import { setBackend, type Backend } from '@/data';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { toISODate, todayIn } from '@/domain';
import { HomeScreen } from '@/features/home/HomeScreen';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { PlanFlow } from '@/test/PlanFlow';
import { useHousehold } from '@/household/store';
import { planSaved, usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { useToast } from '@/ui/toast';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
// Home's household section asks who shares the planner.
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(async (name: string) => ({
      data:
        name === 'list_members'
          ? [
              { user_id: 'u-planner', email: 'alex@example.test', role: 'owner', is_you: true },
              { user_id: 'u-shopper', email: 'sam@example.test', role: 'member', is_you: false },
            ]
          : [],
      error: null,
    })),
  },
  supabaseConfigured: true,
}));
const mockShare = jest.fn(async (_c: { message: string }) => ({ action: 'sharedAction' }));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useIsFocused: () => true,
  router: { navigate: (to: string) => mockNavigate(to) },
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

const ME = 'u-planner';
const THEM = 'u-shopper';
const handOver = jest.fn(async (_weekId: string, _event: string) => {});
let handover = { by: null as string | null, doneBy: null as string | null };
const backend: Backend = {
  ...demoBackend,
  handOver: (...a) => handOver(...a),
  loadPlan: async () => ({ ...(await demoBackend.loadPlan()), handover }),
};

let events: [string, unknown][] = [];
let off = () => {};
beforeEach(async () => {
  process.env.EXPO_PUBLIC_APP_URL = 'https://example.test/app';
  jest.spyOn(Share, 'share').mockImplementation(mockShare as never);
  mockShare.mockClear();
  await AsyncStorage.clear();
  resetDemoBackend();
  setBackend(backend);
  handover = { by: null, doneBy: null };
  handOver.mockClear();
  useRecipes.getState().reset();
  usePlan.getState().reset();
  useCurrent.getState().reset();
  useToast.getState().clear();
  mockNavigate.mockClear();
  useSession.setState({ session: { user: { id: ME } } as never });
  useHousehold.setState({
    loaded: true,
    members: [
      { userId: ME, email: 'alex@example.test', role: 'owner', isYou: true },
      { userId: THEM, email: 'sam@example.test', role: 'member', isYou: false },
    ],
  });
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

/** The plan on the Shop step: stock checked, the usual week loaded, list confirmed. */
async function shopStep() {
  await wrap(<PlanFlow />);
  await screen.findByText("What's at home?");
  await act(async () => {
    const s = usePlan.getState();
    for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
    s.next();
    await s.loadUsual();
    s.next();
    await planSaved();
  });
  await screen.findByRole('heading', { name: 'Shop' });
}

test('Send to shopper records the handover and sends a link to the list', async () => {
  await shopStep();
  expect(screen.getByText('sam@example.test doing the shop?')).toBeTruthy();
  await act(async () => press('Send to shopper'));
  expect(handOver).toHaveBeenCalledWith('preview', 'handed_over');
  // The phone's share sheet, with a link straight to the list.
  expect(mockShare).toHaveBeenCalledWith({ message: expect.stringMatching(/^Shopping list ready: \d+ items\. https:\/\/example\.test\/app\/shop\?from=link$/) });
  expect(events).toContainEqual(['shop_handed_over', expect.objectContaining({ method: 'share' })]);
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  expect(screen.getByText('Sent to sam@example.test. Their Home shows the list.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy();
});

test('the shopper’s Home says the list is ready; finishing the shop tells the planner', async () => {
  // The shopper: the planner handed it over.
  useSession.setState({ session: { user: { id: THEM } } as never });
  await act(async () => {
    await usePlan.getState().load();
    const s = usePlan.getState();
    for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
    s.next();
    await s.loadUsual();
    s.next();
    await planSaved();
  });
  handover = { by: ME, doneBy: null };
  await wrap(<HomeScreen />);
  expect(await screen.findByText('Shopping list ready')).toBeTruthy();
  expect(screen.getByText(/^From alex@example\.test · \d+ items$/)).toBeTruthy();
  expect(events).toContainEqual(['handover_banner_shown', { kind: 'ready' }]);
  await press('Start shop');
  expect(mockNavigate).toHaveBeenCalledWith('/shop');
  expect(usePlan.getState().week!.step).toBe(2);
  expect(events).toContainEqual(['handover_opened', { from: 'home' }]);

  // Finishing the shop records who did it.
  await act(async () => {
    usePlan.getState().tick('coconut');
    handover = { by: null, doneBy: null }; // The next plan's.
    await usePlan.getState().finish();
    await planSaved();
  });
  expect(handOver).toHaveBeenCalledWith('preview', 'shop_done');
  expect(screen.queryByText('Shopping list ready')).toBeNull();
});

test('the planner’s Home says the shop is done, for the rest of that day', async () => {
  const today = toISODate(todayIn());
  const day = { meal: 'thai', serves: 2 };
  const done = (finished: string) => ({ weekId: 'done', weekStart: today, finished, handover: { by: ME, doneBy: THEM }, week: { days: [day], missed: ['coconut'], topped: {} } });
  let finished = today;
  setBackend({ ...backend, loadAhead: async () => [done(finished)] });
  await wrap(<HomeScreen />);
  expect(await screen.findByText('Shop done')).toBeTruthy();
  expect(screen.getByText('sam@example.test couldn’t get 1 item. Still on the list.')).toBeTruthy();
  expect(events).toContainEqual(['handover_banner_shown', { kind: 'done' }]);
  finished = '2020-01-01';
  await act(() => useCurrent.getState().load(true));
  expect(screen.queryByText('Shop done')).toBeNull();
});

test('the shopper’s link opens the shop list', async () => {
  await act(async () => {
    await usePlan.getState().load();
    const s = usePlan.getState();
    for (const k of ['chorizo', 'penne', 'spinach', 'sourcream', 'tortillas']) s.answer(k, 'have');
    s.next();
    await s.loadUsual();
    s.next();
    s.goTo(0);
    await planSaved();
  });
  await wrap(<ShopScreen fromLink />);
  expect(await screen.findByRole('heading', { name: 'Shop' })).toBeTruthy();
  expect(usePlan.getState().week!.step).toBe(2);
  expect(events).toContainEqual(['handover_opened', { from: 'link' }]);
});
