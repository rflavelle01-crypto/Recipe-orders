/** Clearing a day that's been shopped for, and swapping two days (agreed after milestone 18). */
import { create } from 'zustand';

import { track } from '@/analytics';
import { boughtFood, NO_MEAL, NOT_DECIDED, recipeBook, type UpcomingDay } from '@/domain';
import { useRecipes } from '@/recipes/store';

import { putOn, swapDates } from './days';

type Open = {
  /** The day being cleared or swapped. */
  day: UpcomingDay;
  view: 'bought' | 'days' | 'dinners';
  /** What clearing it was going to set: NOT_DECIDED or NO_MEAL. Null when swapping. */
  choice: string | null;
};

type State = { open: Open | null };
type Actions = {
  /** Picks a day to swap with. */
  swap(day: UpcomingDay): void;
  /** Before clearing a day: true if food's been bought for it, and the options are shown instead. */
  warn(day: UpcomingDay | undefined, choice: string): boolean;
  view(v: Open['view']): void;
  close(): void;
  /** Clears it after all: the food stays in Stock. */
  clear(): Promise<void>;
  /** Another dinner that uses the food. */
  other(recipeId: string): Promise<void>;
  /** The day to move it to, or swap with. */
  to(iso: string): Promise<void>;
};

export const useMove = create<State & Actions>((set, get) => {
  const take = () => {
    const o = get().open;
    set({ open: null });
    return o;
  };
  return {
    open: null,
    swap: (day) => set({ open: { day, view: 'days', choice: null } }),
    warn(day, choice) {
      if (!day || (choice !== NOT_DECIDED && choice !== NO_MEAL)) return false;
      const items = Object.keys(boughtFood(day, recipeBook(useRecipes.getState().recipes))).length;
      if (!items) return false;
      track('clear_shopped_warned', { items });
      set({ open: { day, view: 'bought', choice } });
      return true;
    },
    view: (view) => set({ open: get().open && { ...get().open!, view } }),
    close: () => set({ open: null }),
    async clear() {
      const o = take();
      if (!o?.choice) return;
      track('clear_shopped_chosen', { choice: 'clear' });
      await putOn(o.day, o.choice);
    },
    async other(recipeId) {
      const o = take();
      if (!o) return;
      track('clear_shopped_chosen', { choice: 'other' });
      await putOn(o.day, recipeId);
    },
    async to(iso) {
      const o = take();
      if (!o) return;
      if (o.choice) track('clear_shopped_chosen', { choice: 'move' });
      await swapDates(o.day.iso, iso, o.choice ? 'clear' : 'swap');
    },
  };
});
