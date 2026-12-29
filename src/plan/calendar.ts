/**
 * The Plan calendar's confirmed days (agreed, milestone 12): days of finished plans, so the
 * calendar can show what's already shopped for, and change any of them from today on.
 */
import { create } from 'zustand';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { backend } from '@/data';
import type { ConfirmedDay } from '@/data/backend';
import { addDays, changeDay, changedToast, defaultServes, dinnerOf, fromISODate, FULLDAYS, isMissing, NO_MEAL, recipeBook, stockItems, swapDay, toISODate, undoChange, weekdayIndex, type DayChange } from '@/domain';
import { SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

import { usePlan } from './store';

type State = {
  /** By ISO date. */
  days: Record<string, ConfirmedDay>;
  /** The confirmed day the picker is open for. */
  picking: ConfirmedDay | null;
};

type Actions = {
  /** Loads confirmed days from `from` to `to` (ISO dates). */
  load(from: string, to: string): Promise<void>;
  openPicker(c: ConfirmedDay): void;
  closePicker(): void;
  /** A recipe id or NO_MEAL for the open day: stock and the top-up list follow, with Undo. */
  pick(meal: string): Promise<void>;
  reset(): void;
};

export const useCalendar = create<State & Actions>((set, get) => {
  /** Changes a confirmed day: the next stock take gets what isn't used, the top-up list what's needed. */
  const put = async (c: ConfirmedDay, after: ConfirmedDay['day'], undo?: { change: DayChange; waiting: string[] }) => {
    const plan = usePlan.getState().week;
    const r = useRecipes.getState();
    const cur = useCurrent.getState();
    // What this day's dinner is still waiting for was never bought.
    const week = c.weekId === cur.weekId ? cur.week : cur.ahead.find((p) => p.weekId === c.weekId)?.week;
    const book = recipeBook(r.recipes);
    const waiting = week ? (dinnerOf(c.day, book)?.ings ?? []).map((i) => i.k).filter((k) => isMissing(week, k, c.index)) : [];
    // Undo takes back exactly what the change moved.
    const change = undo ? undoChange(undo.change, dinnerOf(c.day, book)?.name ?? '', undo.waiting) : changeDay({
      before: c.day,
      after,
      book,
      cat: r.cat,
      stock: plan ? stockItems(plan.stock, plan.extra) : [],
      answers: plan?.answers ?? {},
      notBought: waiting,
    });
    await backend().changeDay(c.weekId, c.index, after, change);
    set({ days: { ...get().days, [c.date]: { ...c, day: swapDay(c.day, after) } } });
    // The stock take, Home and Tonight change too.
    await Promise.all([usePlan.getState().load(true), useCurrent.getState().load(true)]);
    return { change, waiting };
  };

  return {
    days: {},
    picking: null,

    async load(from, to) {
      try {
        const list = await backend().loadCalendar(from, to);
        const days = { ...get().days };
        for (let d = fromISODate(from), s = from; s <= to; d = addDays(d, 1), s = toISODate(d)) delete days[s];
        for (const c of list) days[c.date] = c;
        set({ days });
      } catch {
        // The calendar shows the plan alone until it loads.
      }
    },

    openPicker: (c) => set({ picking: c }),
    closePicker: () => set({ picking: null }),

    async pick(meal) {
      const c = get().picking;
      set({ picking: null });
      const recipe = meal === NO_MEAL ? NO_MEAL : recipeBook(useRecipes.getState().recipes)[meal];
      if (!c || !recipe) return;
      const after = { meal: recipe === NO_MEAL ? NO_MEAL : recipe.id, serves: defaultServes(recipe) };
      const name = FULLDAYS[weekdayIndex(fromISODate(c.date))];
      try {
        const done = await put(c, after);
        const { change } = done;
        track('shopped_day_changed', { where: 'plan', freed: change.stock.filter((x) => x.q > 0).length, top_up: change.topUp.length });
        showToast(changedToast(name!, c.day, after, recipe === NO_MEAL ? null : recipe.name, change.topUp.length), () => {
          void put({ ...c, day: swapDay(c.day, after) }, c.day, done).catch(() => showToast(SAVE_FAILED));
        });
      } catch {
        showToast(SAVE_FAILED);
      }
    },

    reset: () => set({ days: {}, picking: null }),
  };
});
