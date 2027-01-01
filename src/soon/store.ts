/** Asking for what's coming soon (agreed): once per person for each feature. */
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import type { Feature } from '@/data/backend';

type State = { asked: Feature[]; sending: Feature | null; failed: Feature | null };
type Actions = { load(): Promise<void>; ask(feature: Feature): Promise<void>; reset(): void };

const initial: State = { asked: [], sending: null, failed: null };
let run = 0;

export const useSoon = create<State & Actions>((set, get) => ({
  ...initial,
  async load() {
    const mine = run;
    set({ failed: null });
    try {
      const asked = await backend().requestedFeatures();
      if (mine === run) set((s) => ({ asked: [...new Set([...s.asked, ...asked])] }));
    } catch {
      // Not knowing only means it can be asked for again.
    }
  },
  async ask(feature) {
    if (get().sending || get().asked.includes(feature)) return;
    const mine = run;
    set({ sending: feature, failed: null });
    try {
      await backend().requestFeature(feature);
      track('feature_requested', { feature });
      if (mine === run) set((s) => ({ asked: [...s.asked, feature], sending: null }));
    } catch {
      if (mine === run) set({ failed: feature, sending: null });
    }
  },
  reset() {
    run++;
    set({ ...initial });
  },
}));
