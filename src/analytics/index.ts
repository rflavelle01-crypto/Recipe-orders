/**
 * The only way to send analytics. See docs/analytics.md.
 *
 *   track('tab_viewed', { tab: 'home' })
 */
import { useConsent } from './consent';
import type { EventMap, EventName } from './events';
import { transport } from './transport';
import type { Props } from './transport.types';

export type { EventMap, EventName } from './events';

// Preview mode never sends analytics.
const KEY = process.env.EXPO_PUBLIC_DEMO === '1' ? '' : (process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '');

// Fixed values only: lower-case words, no spaces, short. Anything else is
// treated as possible personal data and dropped.
const SAFE_STRING = /^[a-z_]{1,24}$/;

export function sanitise(props: Record<string, unknown>): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && SAFE_STRING.test(v)) out[k] = v;
    else if (__DEV__) throw new Error(`analytics: property "${k}" is not a safe value`);
  }
  return out;
}

let listeners: ((event: EventName, props: Props) => void)[] = [];

/** Test hook: observe events without a network. */
export function onTrack(fn: (event: EventName, props: Props) => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

export function track<E extends EventName>(
  event: E,
  ...[props]: EventMap[E] extends Record<string, never> ? [] : [EventMap[E]]
): void {
  const clean = sanitise((props ?? {}) as Record<string, unknown>);
  listeners.forEach((l) => l(event, clean));
  if (useConsent.getState().consent !== 'granted') return;
  if (!KEY) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.log('[analytics]', event, clean);
    return;
  }
  transport.capture(event, clean);
}

/** Start or stop the transport whenever consent changes. Call once at app start. */
export function startAnalytics(): () => void {
  const apply = (consent: string) => {
    if (!KEY) return;
    if (consent === 'granted') transport.start(KEY);
    else transport.stop();
  };
  apply(useConsent.getState().consent);
  void useConsent.getState().load();
  return useConsent.subscribe((s, prev) => {
    if (s.consent !== prev.consent) apply(s.consent);
  });
}
