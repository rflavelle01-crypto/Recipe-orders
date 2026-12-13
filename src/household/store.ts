import { create } from 'zustand';

import { useSession } from '@/auth/session';
import { supabase } from '@/lib/supabase';

import { errorCode } from './invite';

export type Member = { userId: string; email: string; role: 'owner' | 'member'; isYou: boolean };
export type Invite = { token: string; expiresAt: string };

type Result<T = void> = { ok: true; value: T } | { ok: false; code: string };

type HouseholdState = {
  members: Member[];
  loaded: boolean;
  load(): Promise<void>;
  getInvite(): Promise<Result<Invite>>;
  resetInvite(): Promise<Result<Invite>>;
  accept(token: string): Promise<Result<string>>;
  remove(userId: string): Promise<Result>;
  leave(): Promise<Result>;
};

const toInvite = (rows: unknown): Invite => {
  const r = (rows as { token: string; expires_at: string }[])[0]!;
  return { token: r.token, expiresAt: r.expires_at };
};

export const useHousehold = create<HouseholdState>((set, get) => ({
  members: [],
  loaded: false,
  async load() {
    const { data, error } = await supabase.rpc('list_members');
    if (error) return;
    const members = (data as { user_id: string; email: string; role: 'owner' | 'member'; is_you: boolean }[]).map((m) => ({
      userId: m.user_id,
      email: m.email,
      role: m.role,
      isYou: m.is_you,
    }));
    set({ members, loaded: true });
  },
  async getInvite() {
    const { data, error } = await supabase.rpc('get_invite');
    return error ? { ok: false, code: errorCode(error) } : { ok: true, value: toInvite(data) };
  },
  async resetInvite() {
    const { data, error } = await supabase.rpc('reset_invite');
    return error ? { ok: false, code: errorCode(error) } : { ok: true, value: toInvite(data) };
  },
  async accept(token) {
    const { data, error } = await supabase.rpc('accept_invite', { p_token: token });
    if (error) return { ok: false, code: errorCode(error) };
    useSession.setState({ householdId: data as string });
    await get().load();
    return { ok: true, value: data as string };
  },
  async remove(userId) {
    const { error } = await supabase.rpc('remove_member', { p_user: userId });
    if (error) return { ok: false, code: errorCode(error) };
    await get().load();
    return { ok: true, value: undefined };
  },
  async leave() {
    const { error } = await supabase.rpc('leave_household');
    if (error) return { ok: false, code: errorCode(error) };
    // Back to a planner of your own.
    await useSession.getState().refreshHousehold();
    await get().load();
    return { ok: true, value: undefined };
  },
}));
