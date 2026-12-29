/**
 * The shop list without signal (milestone 8).
 *
 * In a supermarket the connection comes and goes. This wraps the backend so that:
 * - the plan, the current week and the recipes still open from the last copy kept on this device
 *   when the network is down;
 * - ticks on the shop list and the top-up list are kept on this device and sent, in order, once
 *   the network is back. Anything else that can't be saved still says so, as before.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { track } from '@/analytics';

import type { Backend, CurrentData, KitchenData, PlanData } from './backend';

type Tick = { kind: 'tick' | 'topped'; weekId: string; key: string; on: boolean };

const CACHE = 'offline-cache-v1';
const OUTBOX = 'offline-outbox-v1';
const RETRY_MS = 20_000;

/** Whether the last request reached the server, and how many ticks are waiting to be sent. */
export const useConnection = create<{ offline: boolean; pending: number }>(() => ({ offline: false, pending: 0 }));

/** A request that never reached the server (no signal, or it took too long), as opposed to one it refused. */
export function isNetworkError(e: unknown): boolean {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = e instanceof Error ? `${e.name} ${e.message}` : typeof e === 'object' && e ? String((e as { message?: unknown }).message ?? '') : String(e);
  return /failed to fetch|network ?request failed|networkerror|load failed|fetch failed|timed? ?out|aborterror|offline/i.test(msg);
}

const cacheKey = (scope: string, name: string) => `${CACHE}:${scope}:${name}`;

async function readJSON<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

const writeJSON = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);

async function outbox(): Promise<Tick[]> {
  return (await readJSON<Tick[]>(OUTBOX)) ?? [];
}

/** Puts ticks waiting to be sent on top of a stored copy, so the list shows what you ticked. */
function withPending<T extends { weekId: string }>(data: T, ticks: Tick[], apply: (data: T, t: Tick) => T): T {
  return ticks.filter((t) => t.weekId === data.weekId).reduce(apply, data);
}

const applyToPlan = (p: PlanData, t: Tick): PlanData =>
  t.kind === 'tick' ? { ...p, week: { ...p.week, ticked: { ...p.week.ticked, [t.key]: t.on || undefined } } } : p;

const applyToCurrent = (c: CurrentData, t: Tick): CurrentData =>
  t.kind === 'topped' ? { ...c, week: { ...c.week, topped: { ...c.week.topped, [t.key]: t.on } } } : c;

/**
 * The backend, made to cope without signal. `scope` keeps one household's copy apart from
 * another's on a shared device.
 */
let timer: ReturnType<typeof setInterval> | null = null;

export function withOffline(inner: Backend, scope: () => string | null): Backend {
  let flushing: Promise<void> | null = null;

  const online = () => useConnection.setState({ offline: false });

  async function setPending(ticks: Tick[]) {
    await writeJSON(OUTBOX, ticks);
    useConnection.setState({ pending: ticks.length });
    if (ticks.length && !timer) timer = setInterval(() => void flush(), RETRY_MS);
    if (!ticks.length && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  /** Sends waiting ticks in the order they were made. Stops at the first one that can't get through. */
  function flush(): Promise<void> {
    flushing ??= (async () => {
      let sent = 0;
      try {
        let ticks = await outbox();
        while (ticks.length) {
          const t = ticks[0]!;
          try {
            if (t.kind === 'tick') await inner.setTick(t.weekId, t.key, t.on);
            else await inner.setTopped(t.weekId, t.key, t.on);
          } catch (e) {
            if (isNetworkError(e)) {
              useConnection.setState({ offline: true });
              return;
            }
            // The server refused it (say, that week has gone): drop it rather than retry forever.
          }
          online();
          sent++;
          // Ticks made while this one was being sent stay queued behind it.
          ticks = (await outbox()).filter((x) => !(x.kind === t.kind && x.weekId === t.weekId && x.key === t.key && x.on === t.on));
          await setPending(ticks);
        }
      } finally {
        flushing = null;
        if (sent) track('offline_ticks_sent', { count: sent });
      }
    })();
    return flushing;
  }

  async function queueTick(t: Tick) {
    // Only the latest tick for an item matters.
    const ticks = (await outbox()).filter((x) => !(x.kind === t.kind && x.weekId === t.weekId && x.key === t.key));
    await setPending([...ticks, t]);
  }

  /** Loads from the server and keeps a copy; without signal, uses the copy. */
  async function cached<T>(name: string, view: 'kitchen' | 'plan' | 'current', load: () => Promise<T>, pending?: (data: T, ticks: Tick[]) => T): Promise<T> {
    const s = scope();
    try {
      await flush().catch(() => undefined);
      const data = await load();
      online();
      if (s) void writeJSON(cacheKey(s, name), data);
      return data;
    } catch (e) {
      if (!s || !isNetworkError(e)) throw e;
      const copy = await readJSON<T>(cacheKey(s, name));
      if (copy === null) throw e;
      useConnection.setState({ offline: true });
      track('offline_copy_shown', { view });
      return pending ? pending(copy, await outbox()) : copy;
    }
  }

  async function tick(t: Tick, send: () => Promise<void>) {
    // Earlier ticks go first, so the server ends up with the latest.
    if ((await outbox()).length) return queueTick(t).then(() => void flush());
    try {
      await send();
      online();
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      useConnection.setState({ offline: true });
      await queueTick(t);
    }
  }

  // Try again as soon as the device says it's back, or the app comes to the front.
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', () => void flush());
  AppState.addEventListener?.('change', (st) => {
    if (st === 'active') void flush();
  });
  void outbox().then((ticks) => setPending(ticks));

  return {
    ...inner,
    loadKitchen: () => cached<KitchenData>('kitchen', 'kitchen', () => inner.loadKitchen()),
    loadPlan: () => cached<PlanData>('plan', 'plan', () => inner.loadPlan(), (p, ticks) => withPending(p, ticks, applyToPlan)),
    loadCurrent: (monday) =>
      cached<CurrentData | null>(`current:${monday}`, 'current', () => inner.loadCurrent(monday), (c, ticks) => (c ? withPending(c, ticks, applyToCurrent) : c)),
    loadAhead: (today) => cached<CurrentData[]>(`ahead:${today}`, 'current', () => inner.loadAhead(today), (cs, ticks) => cs.map((c) => withPending(c, ticks, applyToCurrent))),
    setTick: (weekId, key, on) => tick({ kind: 'tick', weekId, key, on }, () => inner.setTick(weekId, key, on)),
    setTopped: (weekId, key, on) => tick({ kind: 'topped', weekId, key, on }, () => inner.setTopped(weekId, key, on)),
  };
}

/** For tests. */
export async function resetOffline() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE) || k === OUTBOX);
  await AsyncStorage.multiRemove(keys);
  if (timer) clearInterval(timer);
  timer = null;
  useConnection.setState({ offline: false, pending: 0 });
}
