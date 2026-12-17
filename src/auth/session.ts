import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { create } from 'zustand';

import { supabase, supabaseConfigured } from '@/lib/supabase';

type Status = 'loading' | 'signedOut' | 'signedIn' | 'error';

type SessionState = {
  status: Status;
  session: Session | null;
  householdId: string | null;
  error: string;
  start(): () => void;
  sendLink(email: string): Promise<{ ok: true } | { ok: false; message: string }>;
  exchange(code: string): Promise<boolean>;
  signOut(): Promise<void>;
};

export const redirectTo = () => Linking.createURL('/auth/callback');

export const useSession = create<SessionState>((set, get) => {
  async function onSession(session: Session | null) {
    if (!session) {
      set({ status: 'signedOut', session: null, householdId: null });
      return;
    }
    set({ session });
    if (get().householdId) return;
    const { data, error } = await supabase.rpc('ensure_household');
    if (error) {
      set({ status: 'error', error: 'We couldn’t load your household. Check your connection and try again.' });
      return;
    }
    set({ status: 'signedIn', householdId: data as string });
  }

  return {
    status: 'loading',
    session: null,
    householdId: null,
    error: '',
    start() {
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
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
      if (error) return { ok: false, message: error.status === 429 ? 'Too many tries. Wait a minute, then send the link again.' : 'We couldn’t send the link. Check the address and try again.' };
      return { ok: true };
    },
    async exchange(code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return !error;
    },
    async signOut() {
      await supabase.auth.signOut();
    },
  };
});
