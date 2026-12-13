import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';

export type Consent = 'granted' | 'denied' | 'unknown';

const KEY = 'analytics-consent';

/** Consent is only asked for on web; on iOS analytics run by default. */
export const needsConsent = Platform.OS === 'web';

type ConsentState = {
  consent: Consent;
  loaded: boolean;
  load(): Promise<void>;
  set(value: 'granted' | 'denied'): Promise<void>;
};

export const useConsent = create<ConsentState>((set) => ({
  consent: needsConsent ? 'unknown' : 'granted',
  loaded: !needsConsent,
  async load() {
    if (!needsConsent) return;
    const v = await AsyncStorage.getItem(KEY);
    set({ consent: v === 'granted' || v === 'denied' ? v : 'unknown', loaded: true });
  },
  async set(value) {
    await AsyncStorage.setItem(KEY, value);
    set({ consent: value });
  },
}));
