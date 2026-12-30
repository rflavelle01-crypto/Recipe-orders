/**
 * The Plan calendar's confirmed days (agreed, milestone 12): days of finished plans, so the
 * calendar can show what's already shopped for, and change any of them from today on.
 */
import { create } from 'zustand';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { backend } from '@/data';
import type { ConfirmedDay } from '@/data/backend';
import { addDays, changeDay, changedToast, chosenDay, dayEvent, dinnerOf, fromISODate, FULLDAYS, isMissing, recipeBook, stockItems, swapDay, todayIn, toISODate, undoChange, weekdayIndex, type DayChange } from '@/domain';
import { SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

import { usePlan } from './store';

type State = {
  /** By ISO date. */
  days: Record<string, ConfirmedDay>;
  /** The confirmed day the picker is open for. */
  picking: ConfirmedDay | null;
  /** The day (ISO) Plan opens at, from Home's Coming up. */
  showing: string | null;
};

type Actions = {
  /** Loads confirmed days from `from` to `to` (ISO dates). */
  load(from: string, to: string): Promise<void>;
  openPicker(c: ConfirmedDay): void;
  closePicker(): void;
  /** Opens Plan at a day, or stops pointing at it. */
  show(date: string | null): void;
  /** Changes a confirmed day without saying so: for moving dinners between days. */
  put(c: ConfirmedDay, after: ConfirmedDay['day']): Promise<void>;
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
    if (get().days[c.date]) set({ days: { ...get().days, [c.date]: { ...c, day: swapDay(c.day, after) } } });
    // The stock take, Home and Tonight change too.
    await Promise.all([usePlan.getState().load(true), useCurrent.getState().load(true)]);
    return { change, waiting };
  };

  return {
    days: {},
    picking: null,
    showing: null,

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
    show: (showing) => set({ showing }),
    put: async (c, after) => void (await put(c, after)),

    async pick(meal) {
      const c = get().picking;
      set({ picking: null });
      const chosen = chosenDay(meal, recipeBook(useRecipes.getState().recipes));
      if (!c || !chosen) return;
      const after = chosen.day;
      const name = FULLDAYS[weekdayIndex(fromISODate(c.date))];
      try {
        const done = await put(c, after);
        const { change } = done;
        track(dayEvent(after.meal), { source: c.date === toISODate(todayIn()) ? 'tonight' : 'plan', weekday: weekdayIndex(fromISODate(c.date)) });
        track('shopped_day_changed', { where: 'plan', freed: change.stock.filter((x) => x.q > 0).length, top_up: change.topUp.length });
        showToast(changedToast(name!, c.day, after, chosen.dinner, change.topUp.length), () => {
          void put({ ...c, day: swapDay(c.day, after) }, c.day, done).catch(() => showToast(SAVE_FAILED));
        });
      } catch {
        showToast(SAVE_FAILED);
      }
    },

    reset: () => set({ days: {}, picking: null, showing: null }),
  };
});
