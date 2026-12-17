import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured = !!url && !!key;

/** Database and sign-in requests give up after this long: with weak signal the app uses its copy instead. */
const TIMEOUT_MS = 12_000;

/**
 * fetch with a time limit. Edge Functions are left alone: reading a cookbook photo can take
 * longer, and recipe import has its own limits and messages.
 */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (target.includes('/functions/v1/') || init?.signal) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  global: { fetch: fetchWithTimeout },
  auth: {
    // During static web rendering there's no window; skip storage there.
    storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // The /auth/callback route exchanges the code itself, on web and iOS.
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
