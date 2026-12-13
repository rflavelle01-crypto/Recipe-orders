import { onTrack, sanitise, track } from '../index';
import { useConsent } from '../consent';
import { FUNNEL } from '../events';

describe('analytics', () => {
  it('keeps numbers, booleans and fixed values', () => {
    expect(sanitise({ dinners: 6, on: true, tab: 'home' })).toEqual({ dinners: 6, on: true, tab: 'home' });
  });

  it('refuses anything that could be personal data', () => {
    expect(() => sanitise({ name: 'Granny’s pie' })).toThrow('not a safe value');
    expect(() => sanitise({ url: 'https://example.com/recipe' })).toThrow();
    expect(() => sanitise({ email: 'a@b.co' })).toThrow();
    expect(() => sanitise({ n: Number.NaN })).toThrow();
  });

  it('notifies observers with typed events, whatever the consent', () => {
    useConsent.setState({ consent: 'denied' });
    const seen: unknown[] = [];
    const off = onTrack((e, p) => seen.push([e, p]));
    track('tab_viewed', { tab: 'plan' });
    track('undo_used');
    off();
    expect(seen).toEqual([['tab_viewed', { tab: 'plan' }], ['undo_used', {}]]);
  });

  it('defines the funnel in order', () => {
    expect(FUNNEL).toEqual(['stock_take_started', 'week_confirmed', 'shop_started', 'shop_finished', 'plan_finished']);
  });
});
