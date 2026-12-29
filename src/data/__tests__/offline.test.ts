import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Backend, CurrentData, PlanData } from '@/data/backend';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { onTrack } from '@/analytics';
import { isNetworkError, resetOffline, useConnection, withOffline } from '@/data/offline';

const NET = () => new TypeError('Failed to fetch');
const REFUSED = () => Object.assign(new Error('permission denied for table week_days'), { code: '42501' });

let net = true;
let sent: [string, string, string, boolean][] = [];
let refuse = false;
let scope: string | null = 'hh-1';
let inner: Backend;
let b: Backend;

const plan = (): PlanData => ({ weekId: 'w1', weekStart: '2026-12-21', regulars: [], usual: [], week: { step: 2, stepMax: 2, days: [], stock: [], extra: [], answers: {}, carry: [], regularsOn: {}, ticked: { rice: true }, fixes: {} } as unknown as PlanData['week'] });
const current = (): CurrentData => ({ weekId: 'c1', weekStart: '2026-12-14', week: { days: [], missed: ['coconut', 'spinach'], topped: {} } });

beforeEach(async () => {
  await AsyncStorage.clear();
  await resetOffline();
  resetDemoBackend();
  net = true;
  refuse = false;
  sent = [];
  scope = 'hh-1';
  const guard = <T>(f: () => Promise<T>) => (net ? f() : Promise.reject(NET()));
  inner = {
    ...demoBackend,
    loadPlan: () => guard(async () => plan()),
    loadCurrent: () => guard(async () => current()),
    loadAhead: () => guard(async () => [current()]),
    setTick: (w, k, on) => guard(async () => { if (refuse) throw REFUSED(); sent.push(['tick', w, k, on]); }),
    setTopped: (w, k, on) => guard(async () => { if (refuse) throw REFUSED(); sent.push(['topped', w, k, on]); }),
  };
  b = withOffline(inner, () => scope);
});
afterAll(() => resetOffline());

test('network errors are told apart from refusals', () => {
  expect(isNetworkError(NET())).toBe(true);
  expect(isNetworkError({ message: 'TypeError: Network request failed' })).toBe(true);
  expect(isNetworkError({ message: 'AbortError: signal is aborted without reason' })).toBe(true);
  expect(isNetworkError(REFUSED())).toBe(false);
});

test('without signal, the plan opens from the copy kept on this phone', async () => {
  expect((await b.loadPlan()).week.ticked).toEqual({ rice: true });
  expect(useConnection.getState().offline).toBe(false);
  net = false;
  const events: [string, unknown][] = [];
  const off = onTrack((e, p) => events.push([e, p]));
  const copy = await b.loadPlan();
  off();
  expect(events).toEqual([['offline_copy_shown', { view: 'plan' }]]);
  expect(copy.weekId).toBe('w1');
  expect(useConnection.getState().offline).toBe(true);
  net = true;
  await b.loadPlan();
  expect(useConnection.getState().offline).toBe(false);
});

test('no copy yet, a refusal, or another household: the error stands', async () => {
  net = false;
  await expect(b.loadPlan()).rejects.toThrow('Failed to fetch');
  net = true;
  await b.loadPlan();
  scope = 'hh-2';
  net = false;
  await expect(b.loadPlan()).rejects.toThrow('Failed to fetch');
  scope = 'hh-1';
  inner.loadPlan = () => Promise.reject(REFUSED());
  await expect(b.loadPlan()).rejects.toThrow('permission denied');
});

test('ticks without signal are kept, shown, and sent in order when the signal is back', async () => {
  await b.loadPlan();
  await b.loadCurrent('2026-12-14');
  net = false;
  await b.setTick('w1', 'pasta', true);
  await b.setTick('w1', 'rice', false);
  await b.setTopped('c1', 'coconut', true);
  await b.setTick('w1', 'pasta', false); // changed mind: only the latest is sent
  await b.setTick('w1', 'pasta', true);
  expect(sent).toEqual([]);
  expect(useConnection.getState()).toEqual({ offline: true, pending: 3 });
  // Reopening without signal shows them.
  expect((await b.loadPlan()).week.ticked).toEqual({ pasta: true, rice: undefined });
  expect((await b.loadCurrent('2026-12-14'))!.week.topped).toEqual({ coconut: true });

  net = true;
  const events: [string, unknown][] = [];
  const off = onTrack((e, p) => events.push([e, p]));
  await b.loadPlan(); // any request that gets through sends the queue first
  off();
  expect(events).toEqual([['offline_ticks_sent', { count: 3 }]]);
  expect(sent).toEqual([
    ['tick', 'w1', 'rice', false],
    ['topped', 'c1', 'coconut', true],
    ['tick', 'w1', 'pasta', true],
  ]);
  expect(useConnection.getState()).toEqual({ offline: false, pending: 0 });
});

test('a tick made while others wait goes after them', async () => {
  net = false;
  await b.setTick('w1', 'pasta', true);
  net = true;
  await b.setTick('w1', 'rice', true);
  await new Promise((r) => setTimeout(r, 0));
  await b.loadPlan();
  expect(sent).toEqual([
    ['tick', 'w1', 'pasta', true],
    ['tick', 'w1', 'rice', true],
  ]);
});

test('a queued tick the server refuses is dropped, not retried forever', async () => {
  net = false;
  await b.setTick('w1', 'pasta', true);
  net = true;
  refuse = true;
  await b.loadPlan();
  expect(useConnection.getState().pending).toBe(0);
  expect(sent).toEqual([]);
});

test('a tick the server refuses while online still fails as before', async () => {
  refuse = true;
  await expect(b.setTick('w1', 'pasta', true)).rejects.toThrow('permission denied');
  expect(useConnection.getState().pending).toBe(0);
});

test('signing out clears the copies and the queue', async () => {
  await b.loadPlan();
  net = false;
  await b.setTick('w1', 'pasta', true);
  await resetOffline();
  expect(useConnection.getState()).toEqual({ offline: false, pending: 0 });
  await expect(b.loadPlan()).rejects.toThrow('Failed to fetch');
});
