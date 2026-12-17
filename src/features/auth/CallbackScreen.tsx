import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useSession } from '@/auth/session';
import { pendingInvite } from '@/household/invite';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

/** Lands here from the magic link (web URL or mealplanner:// deep link). */
export function CallbackScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const exchange = useSession((s) => s.exchange);
  const status = useSession((s) => s.status);
  const [exchangeFailed, setFailed] = useState(false);
  const failed = !code || exchangeFailed;
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!code) return;
    void exchange(code).then((ok) => {
      if (!ok) setFailed(true);
    });
  }, [code, exchange]);

  // Go home once the session and household are ready.
  useEffect(() => {
    if (status !== 'signedIn') return;
    void pendingInvite.get().then((t) => (t ? router.replace({ pathname: '/join/[token]', params: { token: t } }) : router.replace('/')));
  }, [status]);

  return (
    <Screen
      header={<Header eyebrow="Meal planner" title={failed ? 'Link didn’t work' : 'Signing you in…'} />}
      actionBar={failed ? <ActionBar primary={{ label: 'Send a new link', onPress: () => router.replace('/sign-in') }} /> : undefined}
    >
      {failed ? (
        <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>
          This link has expired or was opened on a different device. Send a new one and open it here.
        </Text>
      ) : null}
    </Screen>
  );
}
