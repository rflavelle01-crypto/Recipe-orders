import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** A link into the app, e.g. `/plan?step=shop`. A public web address when configured, so it opens for anyone. */
export function appUrl(path: string): string {
  const base = process.env.EXPO_PUBLIC_APP_URL;
  if (base) return `${base.replace(/\/$/, '')}${path}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}${path}`;
  return Linking.createURL(path);
}
