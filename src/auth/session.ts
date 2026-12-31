import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { create } from 'zustand';

import { DEMO } from '@/data/mode';
import { isNetworkError, resetOffline } from '@/data/offline';
import { pendingInvite } from '@/household/invite';
import { supabase, supabaseConfigured } from '@/lib/supabase';

type Status = 'loading' | 'signedOut' | 'signedIn' | 'error';

type SessionState = {
  status: Status;
  session: Session | null;
  householdId: string | null;
  error: string;
  start(): () => void;
  sendLink(email: string): Promise<{ ok: true } | { ok: false; message: string; notInvited?: boolean }>;
  exchange(code: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** Re-run ensure_household, e.g. after leaving a shared planner. */
  refreshHousehold(): Promise<void>;
};

/** Where the magic link sends you back to: the public web address when set. */
export const redirectTo = () => {
  const base = process.env.EXPO_PUBLIC_APP_URL;
  return base ? `${base.replace(/\/$/, '')}/auth/callback` : Linking.createURL('/auth/callback');
};

export const NOT_INVITED = 'That email doesn’t have an account, and new ones need an invite link. Ask someone who uses the planner to send you one.';
export const INVITE_NOT_LIVE = 'That invite link no longer works. Ask for a new one.';

const HOUSEHOLD = 'household-v1';

/**
 * The session supabase-js keeps on the device. When the app starts without signal and the
 * access token has run out, supabase-js can't refresh it and reports no session, though the
 * session is still stored and will refresh once the network is back. Use it meanwhile.
 */
async function storedSession(): Promise<Session | null> {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const raw = await AsyncStorage.getItem(key);
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s?.refresh_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

export const useSession = create<SessionState>((set, get) => {
  async function onSession(found: Session | null) {
    const session = found ?? (await storedSession());
    if (!session) {
      set({ status: 'signedOut', session: null, householdId: null });
      return;
    }
    set({ session });
    if (get().householdId) return;
    // Signing in from an invite link: join that planner instead of making one.
    if (await pendingInvite.get()) {
      set({ status: 'signedIn' });
      return;
    }
    const { data, error } = await supabase.rpc('ensure_household');
    const known = `${HOUSEHOLD}:${session.user.id}`;
    if (error) {
      // No signal: carry on with the household this person last used here.
      const last = isNetworkError(error) ? await AsyncStorage.getItem(known).catch(() => null) : null;
      if (last) return set({ status: 'signedIn', householdId: last });
      set({ status: 'error', error: 'We couldn’t load your household. Check your connection and try again.' });
      return;
    }
    void AsyncStorage.setItem(known, data as string).catch(() => undefined);
    set({ status: 'signedIn', householdId: data as string });
  }

  return {
    status: 'loading',
    session: null,
    householdId: null,
    error: '',
    start() {
      // Preview mode: no sign-in, local sample data.
      if (DEMO) {
        set({ status: 'signedIn', householdId: 'preview' });
        return () => {};
      }
      if (!supabaseConfigured) {
        set({ status: 'error', error: 'Supabase isn’t configured. Copy .env.example to .env and fill it in.' });
        return () => {};
      }
      void supabase.auth.getSession().then(({ data }) => onSession(data.session));
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        // Defer: supabase-js warns against awaiting other calls inside this callback.
        setTimeout(() => void onSession(session), 0);
      });
      return () => data.subscription.unsubscribe();
    },
    async sendLink(email) {
      // A new account needs an invite (agreed): the link's token goes along, and the database checks it.
      const invite = await pendingInvite.get();
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo(), ...(invite ? { data: { invite } } : {}) } });
      if (error && /signup_not_invited|saving new user/i.test(error.message)) return { ok: false, message: invite ? INVITE_NOT_LIVE : NOT_INVITED, notInvited: true };
      if (error) return { ok: false, message: error.status === 429 ? 'Too many tries. Wait a minute, then send the link again.' : 'We couldn’t send the link. Check the address and try again.' };
      return { ok: true };
    },
    async exchange(code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return !error;
    },
    async signOut() {
      await supabase.auth.signOut();
      // Nothing of this household stays on the device.
      await resetOffline();
    },
    async refreshHousehold() {
      const { data, error } = await supabase.rpc('ensure_household');
      if (error) return;
      const id = get().session?.user.id;
      if (id) void AsyncStorage.setItem(`${HOUSEHOLD}:${id}`, data as string).catch(() => undefined);
      set({ householdId: data as string });
    },
  };
});
