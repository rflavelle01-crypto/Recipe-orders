import AsyncStorage from '@react-native-async-storage/async-storage';

import { INVITE_NOT_LIVE, NOT_INVITED, useSession } from '@/auth/session';
import { pendingInvite } from '@/household/invite';
import { supabase } from '@/lib/supabase';

const refused = { data: { user: null, session: null }, error: Object.assign(new Error('signup_not_invited'), { status: 500 }) };
// The web address the link comes back to.
process.env.EXPO_PUBLIC_APP_URL = 'https://app.example.test';
const otp = jest.spyOn(supabase.auth, 'signInWithOtp');
beforeEach(async () => {
  await AsyncStorage.clear();
  otp.mockReset();
});

test('an email with no account and no invite is told it needs one', async () => {
  otp.mockResolvedValue(refused as never);
  expect(await useSession.getState().sendLink('new@example.test')).toEqual({ ok: false, message: NOT_INVITED, notInvited: true });
  expect(otp.mock.calls[0]![0].options).not.toHaveProperty('data');
});

test('signing in from an invite link sends its token along', async () => {
  await pendingInvite.set('tok');
  otp.mockResolvedValue({ data: { user: null, session: null }, error: null } as never);
  expect(await useSession.getState().sendLink('new@example.test')).toEqual({ ok: true });
  expect(otp.mock.calls[0]![0].options).toMatchObject({ data: { invite: 'tok' } });
  otp.mockResolvedValue(refused as never);
  expect(await useSession.getState().sendLink('new@example.test')).toMatchObject({ message: INVITE_NOT_LIVE });
});
