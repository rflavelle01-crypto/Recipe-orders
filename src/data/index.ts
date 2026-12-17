import type { Backend } from './backend';
import { demoBackend } from './demoBackend';
import { DEMO } from './mode';
import { withOffline } from './offline';
import { supabaseBackend } from './supabaseBackend';
import { useSession } from '@/auth/session';

export type { Backend, KitchenData } from './backend';
export { DEMO } from './mode';
export { useConnection } from './offline';

let override: Backend | null = null;
// Only the real backend needs to cope without signal; the preview keeps everything on the device.
let live: Backend | null = null;

export function backend(): Backend {
  if (override) return override;
  if (DEMO) return demoBackend;
  return (live ??= withOffline(supabaseBackend, () => useSession.getState().householdId));
}

/** Tests swap in their own backend. */
export function setBackend(b: Backend | null) {
  override = b;
}
