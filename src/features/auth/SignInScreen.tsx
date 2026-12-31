import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { pendingInvite } from '@/household/invite';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** Email magic link. Not in the prototype: copy to be agreed. */
export function SignInScreen() {
  const sendLink = useSession((s) => s.sendLink);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    void pendingInvite.get().then((t) => setJoining(!!t));
  }, []);

  async function submit() {
    const e = email.trim();
    if (!e) return setError('Enter your email address.');
    if (!looksLikeEmail(e)) return setError('That doesn’t look like an email address.');
    setBusy(true);
    const res = await sendLink(e);
    setBusy(false);
    if (res.ok) setSentTo(e);
    else {
      setError(res.message);
      if (res.notInvited) track('sign_up_refused');
    }
  }

  if (sentTo) {
    return (
      <Screen
        header={<Header eyebrow="Meal planner" title="Check your email" />}
        actionBar={<ActionBar primary={{ label: 'Use a different email', onPress: () => { setSentTo(''); setEmail(''); } }} />}
      >
        <Text role="status" aria-live="polite" style={{ color: colour.muted, lineHeight: 21 }}>
          {`We’ve sent a sign-in link to ${sentTo}. Open it on this device.`}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen
      header={<Header eyebrow="Meal planner" title="Sign in" />}
      actionBar={<ActionBar primary={{ label: busy ? 'Sending…' : 'Email me a link', disabled: busy, onPress: submit }} />}
    >
      <View style={{ gap: 8 }}>
        <Text style={{ color: colour.muted, lineHeight: 21 }}>
          {joining ? 'Sign in to join the planner you were invited to. We’ll email you a link. No password needed.' : 'We’ll email you a link to sign in. No password needed. New here? Open your invite link first.'}
        </Text>
        <Text nativeID="email-label" style={{ fontFamily: font.semibold, fontSize: 14, marginTop: 8 }}>Email address</Text>
        <TextInput
          accessibilityLabelledBy="email-label"
          aria-labelledby="email-label"
          aria-invalid={!!error}
          aria-describedby={error ? 'email-error' : undefined}
          value={email}
          onChangeText={(t) => { setEmail(t); setError(''); }}
          onSubmitEditing={submit}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          textContentType="emailAddress"
          style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colour.surface, fontFamily: font.body, fontSize: 16, color: colour.ink, borderWidth: error ? 2 : 1, borderColor: error ? colour.error : colour.checkboxBorder }}
        />
        {error ? (
          <Text nativeID="email-error" role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 13 }}>{error}</Text>
        ) : null}
      </View>
    </Screen>
  );
}
