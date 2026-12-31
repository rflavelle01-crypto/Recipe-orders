/**
 * Dinner suggestions (agreed, milestone 18): the one being looked at, and putting it on a day.
 * Whichever plan the day belongs to does the work, so its shopping, stock and Undo all follow.
 */
import { router } from 'expo-router';
import { create } from 'zustand';

import { track } from '@/analytics';
import type { SuggestionKind } from '@/analytics/events';
import type { UpcomingDay } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { putOn } from '@/plan/days';
import { registerReturn } from '@/recipes/store';

export type From = 'home' | 'plan';
type Open = { recipeId: string; kind: SuggestionKind; from: From; /** The last day to offer (a use-by date). */ until?: string };

type State = { open: Open | null; from: From };
type Actions = {
  show(o: Open): void;
  close(): void;
  /** Puts the open suggestion on a day. */
  choose(c: UpcomingDay): Promise<void>;
  /** More dinners on recipe sites. One that's imported and saved comes back here to choose its day. */
  explore(kind: SuggestionKind, from: From, have: string[], wish: string): void;
  /** The same, choosing what to look for first. */
  ask(from: From, dayName: string, have: string[]): void;
};

export const useSuggest = create<State & Actions>((set, get) => ({
  open: null,
  from: 'home',

  show(open) {
    set({ open, from: open.from });
    track('suggestion_opened', { kind: open.kind, from: open.from });
  },
  close: () => set({ open: null }),

  async choose(c) {
    const o = get().open;
    if (!o) return;
    set({ open: null });
    if (await putOn(c, o.recipeId)) track('suggestion_added', { kind: o.kind, from: o.from });
  },

  explore(kind, from, have, wish) {
    set({ open: null, from });
    track('suggestion_explored', { kind, from });
    void useIdeas.getState().open({ ctx: 'suggest', day: 0 }, 'your plan', have, wish);
  },

  ask(from, dayName, have) {
    set({ open: null, from });
    useIdeas.getState().ask({ ctx: 'suggest', day: 0 }, dayName, have);
  },
}));

registerReturn('suggest', (_rt, recipe) => {
  const { from, show } = useSuggest.getState();
  router.navigate(from === 'home' ? '/' : '/plan');
  show({ recipeId: recipe.id, kind: 'web', from });
});
