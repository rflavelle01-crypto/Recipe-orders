import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

const PENDING = 'pending-invite';

/** The link to send. A public web address when configured, so it opens for anyone. */
export function inviteUrl(token: string): string {
  const base = process.env.EXPO_PUBLIC_APP_URL;
  if (base) return `${base.replace(/\/$/, '')}/join/${token}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join/${token}`;
  return Linking.createURL(`/join/${token}`);
}

/** Remember an invite across sign-in (the magic link may open in a new tab). */
export const pendingInvite = {
  set: (token: string) => AsyncStorage.setItem(PENDING, token),
  get: () => AsyncStorage.getItem(PENDING),
  clear: () => AsyncStorage.removeItem(PENDING),
};

export type InviteStatus = 'valid' | 'expired' | 'used' | 'full' | 'invalid' | 'member';

/** Error codes raised by the database functions, in words. */
export const INVITE_ERRORS: Record<string, string> = {
  invite_invalid: 'This link doesn’t work any more. Ask for a new one.',
  invite_used: 'This link has already been used. Ask for a new one.',
  invite_expired: 'This link has expired. Ask for a new one.',
  planner_full: 'This planner is already shared by two people.',
  already_shared: 'You already share a planner with someone. Leave it first, then open this link again.',
};

export function errorCode(e: { message?: string } | null | undefined): string {
  return e?.message?.trim() ?? 'unknown';
}
