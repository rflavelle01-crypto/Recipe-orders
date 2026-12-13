import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured = !!url && !!key;

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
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
