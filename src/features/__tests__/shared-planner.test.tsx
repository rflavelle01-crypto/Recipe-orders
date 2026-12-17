import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { useSession } from '@/auth/session';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { JoinScreen } from '@/features/join/JoinScreen';
import { pendingInvite } from '@/household/invite';
import { useHousehold } from '@/household/store';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) }, supabaseConfigured: true }));
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  router: { push: (...a: unknown[]) => mockRouter.push(...a), replace: (...a: unknown[]) => mockRouter.replace(...a) },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ token: 'tok123' }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

process.env.EXPO_PUBLIC_APP_URL = 'https://planner.example';

beforeEach(async () => {
  mockRpc.mockReset();
  mockRouter.push.mockReset();
  mockRouter.replace.mockReset();
  useHousehold.setState({ members: [], loaded: false });
  await pendingInvite.clear();
});

describe('Join page', () => {
  it('signed out: valid link asks you to sign in and remembers the invite', async () => {
    useSession.setState({ status: 'signedOut', householdId: null });
    mockRpc.mockResolvedValue({ data: [{ status: 'valid', has_own_planner: false }], error: null });
    const seen: unknown[] = [];
    const off = onTrack((e, p) => seen.push([e, p]));
    await wrap(<JoinScreen />);
    expect(await screen.findByRole('heading', { name: 'You’re invited' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in to join' }));
    expect(await pendingInvite.get()).toBe('tok123');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
    off();
    expect(seen).toContainEqual(['join_page_viewed', { status: 'valid' }]);
  });

  it('signed in with a planner of your own: warns before joining, then joins', async () => {
    useSession.setState({ status: 'signedIn', householdId: 'mine' });
    mockRpc.mockImplementation(async (fn: string) =>
      fn === 'invite_status' ? { data: [{ status: 'valid', has_own_planner: true }], error: null }
      : fn === 'accept_invite' ? { data: 'theirs', error: null }
      : { data: [], error: null },
    );
    await wrap(<JoinScreen />);
    expect(await screen.findByText(/Its recipes and plans will be deleted/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Join planner' }));
    expect(mockRpc).toHaveBeenCalledWith('accept_invite', { p_token: 'tok123' });
    expect(useSession.getState().householdId).toBe('theirs');
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('explains a link that no longer works', async () => {
    useSession.setState({ status: 'signedIn', householdId: 'mine' });
    mockRpc.mockResolvedValue({ data: [{ status: 'used', has_own_planner: true }], error: null });
    await wrap(<JoinScreen />);
    expect(await screen.findByRole('heading', { name: 'Link already used' })).toBeTruthy();
    expect(screen.getByText('This link has already been used. Ask for a new one.')).toBeTruthy();
  });

  it('shows the reason when joining fails', async () => {
    useSession.setState({ status: 'signedIn', householdId: 'mine' });
    mockRpc.mockImplementation(async (fn: string) =>
      fn === 'invite_status' ? { data: [{ status: 'valid', has_own_planner: false }], error: null } : { data: null, error: { message: 'planner_full' } },
    );
    await wrap(<JoinScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Join planner' }));
    expect(await screen.findByText('This planner is already shared by two people.')).toBeTruthy();
  });
});

describe('Home: household row', () => {
  it('on your own: offers an invite link, which can be copied', async () => {
    mockRpc.mockImplementation(async (fn: string) =>
      fn === 'list_members' ? { data: [{ user_id: 'u1', email: 'me@example.test', role: 'owner', is_you: true }], error: null }
      : { data: [{ token: 'abc', expires_at: '2026-12-20T20:00:00Z' }], error: null },
    );
    const events: string[] = [];
    const off = onTrack((e) => events.push(e));
    await wrap(<HouseholdSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Invite someone to plan with you/ }));
    expect(await screen.findByText('https://planner.example/join/abc')).toBeTruthy();
    expect(screen.getByText('The link works once and expires on Sunday 20 Dec.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    await act(async () => {});
    off();
    expect(events).toEqual(['invite_opened', 'invite_link_copied']);
  });

  it('shared: shows who, and the owner can remove them', async () => {
    mockRpc.mockImplementation(async (fn: string) =>
      fn === 'list_members'
        ? { data: [
            { user_id: 'u1', email: 'me@example.test', role: 'owner', is_you: true },
            { user_id: 'u2', email: 'sam@example.test', role: 'member', is_you: false },
          ], error: null }
        : { data: null, error: null },
    );
    await wrap(<HouseholdSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Shared with sam@example.test/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove sam@example.test' }));
    expect(screen.getByRole('heading', { name: 'Remove sam@example.test?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(mockRpc).toHaveBeenCalledWith('remove_member', { p_user: 'u2' });
  });
});
