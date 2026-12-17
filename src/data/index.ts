import type { Backend } from './backend';
import { demoBackend } from './demoBackend';
import { DEMO } from './mode';
import { supabaseBackend } from './supabaseBackend';

export type { Backend, KitchenData } from './backend';
export { DEMO } from './mode';

let override: Backend | null = null;

export function backend(): Backend {
  return override ?? (DEMO ? demoBackend : supabaseBackend);
}

/** Tests swap in their own backend. */
export function setBackend(b: Backend | null) {
  override = b;
}
