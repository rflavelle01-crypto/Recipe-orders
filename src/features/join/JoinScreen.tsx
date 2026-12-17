import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { INVITE_ERRORS, type InviteStatus, pendingInvite } from '@/household/invite';
import { useHousehold } from '@/household/store';
import { supabase } from '@/lib/supabase';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { showToast } from '@/ui/toast';
import { colour, font } from '@/ui/tokens';

const TITLES: Record<InviteStatus, string> = {
  valid: 'You’re invited',
  member: 'You’re already in',
  expired: 'Link expired',
  used: 'Link already used',
  full: 'Planner is full',
  invalid: 'Link doesn’t work',
};

const BODIES: Record<Exclude<InviteStatus, 'valid'>, string> = {
  member: 'You already share this planner.',
  expired: INVITE_ERRORS.invite_expired!,
  used: INVITE_ERRORS.invite_used!,
  full: INVITE_ERRORS.planner_full!,
  invalid: INVITE_ERRORS.invite_invalid!,
};

/** /join/<token>: the page the invite link opens. */
export function JoinScreen() {
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const accept = useHousehold((s) => s.accept);
  const [state, setState] = useState<{ status: InviteStatus; hasOwn: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void supabase.rpc('invite_status', { p_token: token }).then(({ data, error: e }) => {
      if (!live) return;
      const row = (data as { status: InviteStatus; has_own_planner: boolean }[] | null)?.[0];
      const status: InviteStatus = e || !row ? 'invalid' : row.status;
      setState({ status, hasOwn: !!row?.has_own_planner });
      track('join_page_viewed', { status });
    });
    return () => {
      live = false;
    };
  }, [token, signedIn]);

  async function goHome() {
    await pendingInvite.clear();
    if (!useSession.getState().householdId) await useSession.getState().refreshHousehold();
    router.replace('/');
  }

  async function join() {
    if (!signedIn) {
      await pendingInvite.set(token);
      router.push('/sign-in');
      return;
    }
    setBusy(true);
    const res = await accept(token);
    setBusy(false);
    if (!res.ok) {
      const reason = res.code in INVITE_ERRORS ? (res.code as 'invite_invalid') : 'unknown';
      track('invite_accept_failed', { reason });
      setError(INVITE_ERRORS[res.code] ?? 'We couldn’t add you to the planner. Try again.');
      return;
    }
    track('invite_accepted', { had_own_planner: !!state?.hasOwn });
    await pendingInvite.clear();
    router.replace('/');
    showToast('You’ve joined the planner');
  }

  const status = state?.status;
  const action =
    !status ? undefined
    : status === 'valid' ? <ActionBar primary={{ label: busy ? 'Joining…' : signedIn ? 'Join planner' : 'Sign in to join', disabled: busy, onPress: join }} />
    : signedIn ? <ActionBar primary={{ label: 'Go to Home', onPress: goHome }} />
    : undefined;

  return (
    <Screen header={<Header eyebrow="Meal planner" title={status ? TITLES[status] : 'Opening invite…'} />} actionBar={action}>
      {status === 'valid' ? (
        <View style={{ gap: 12 }}>
          <Text style={{ color: colour.muted, lineHeight: 21 }}>
            Join to share one meal planner: the week’s dinners, recipes, stock take and shopping list. You’ll both see and change the same plan.
          </Text>
          {signedIn && state?.hasOwn ? (
            <View style={{ backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 12, padding: 12 }}>
              <Text style={{ color: colour.amberText, fontSize: 14, lineHeight: 20 }}>
                You’ll leave the planner you use now. Its recipes and plans will be deleted.
              </Text>
            </View>
          ) : null}
          {error ? <Text role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 14 }}>{error}</Text> : null}
        </View>
      ) : status ? (
        <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{BODIES[status]}</Text>
      ) : null}
    </Screen>
  );
}
