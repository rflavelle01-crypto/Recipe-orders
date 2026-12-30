/**
 * The current plan: the finished plan you're living in, shown on Home and Tonight. Which plan: the
 * one finished last that covers today (agreed, milestone 10). A plan finished early waits for its
 * first day, so Home keeps showing the days you're in.
 * Changes show at once and are saved in the background, in order.
 */
import { router } from 'expo-router';
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import type { CurrentData } from '@/data/backend';
import {
  addDays,
  changeDay,
  changedToast,
  chosenDay,
  dayEvent,
  daysBetween,
  dinnerOf,
  fromISODate,
  FULLDAYS,
  isMissing,
  NO_MEAL,
  recipeBook,
  setDay,
  setMissing,
  stockItems,
  swapDay,
  todayIn,
  toggleTopped,
  toISODate,
  undoChange,
  weekdayIndex,
  type CurrentWeek,
  type Day,
  type DayChange,
} from '@/domain';
import { usePlan } from '@/plan/store';
import { registerReturn, SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

export const CURRENT_LOAD_FAILED = 'We couldn’t load your plan. Check your connection and try again.';

type State = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** The day this was loaded for (ISO date): a new day loads afresh. */
  today: string;
  weekId: string;
  /** The plan's first day (ISO date). */
  weekStart: string;
  /** Null when no finished plan covers today: "Nothing planned". */
  week: CurrentWeek | null;
  /** Confirmed plans not over yet, in the order they were finished: for shopping ahead (milestone 16). */
  ahead: CurrentData[];
  /** The day the meal picker is open for (index in the plan), or null. */
  pickDay: number | null;
};

type Actions = {
  /** Loads the plan for today; again if forced, or once a new day comes round. */
  load(force?: boolean): Promise<void>;
  /** Home's top-up list: tick a missed item bought, or untick it. */
  toggleTop(k: string): void;
  /** The same for a confirmed plan that hasn't started yet, from the Shop tab. */
  toggleAhead(weekId: string, k: string): void;
  /** Opens the picker for a day of the plan (today by default). */
  openPicker(day?: number): void;
  closePicker(): void;
  /** The picker: a recipe id, or NO_MEAL. With no plan covering today, a one-day plan starts. */
  pick(meal: string): Promise<void>;
  /** Picker → "+ Add a new recipe for Thursday". */
  addNewRecipe(): void;
  /** Tonight's Cooked button (agreed, milestone 13): today's dinner is made. With Undo. */
  cook(): void;
  reset(): void;
};

const initial: State = { status: 'idle', today: '', weekId: '', weekStart: '', week: null, ahead: [], pickDay: null };

const todayISO = () => toISODate(todayIn());

/** Today's index in the current plan (its first day is 0). With no plan, today's weekday (0 = Monday). */
export function todayIndex(weekStart = useCurrent.getState().weekStart): number {
  return weekStart ? daysBetween(fromISODate(weekStart), todayIn()) : weekdayIndex(todayIn());
}

/** A plan day's full weekday name: "Thursday". */
export function dayFullName(weekStart: string, i: number): string {
  return FULLDAYS[weekdayIndex(weekStart ? addDays(fromISODate(weekStart), i) : todayIn())]!;
}

let queue: Promise<unknown> = Promise.resolve();
function persist(write: () => Promise<void>) {
  queue = queue.then(write).catch(() => showToast(SAVE_FAILED));
}

/** For tests: wait for queued saves. */
export const currentSaved = () => queue;

export const useCurrent = create<State & Actions>((set, get) => {
  const week = () => get().week!;

  /** The next stock take, to work out what a change takes from it or adds to it. */
  const nextStock = async () => {
    const plan = usePlan.getState();
    if (plan.status !== 'ready') await plan.load();
    const w = usePlan.getState().week;
    return w ? { stock: stockItems(w.stock, w.extra), answers: w.answers } : { stock: [], answers: {} };
  };

  /** Changes a day: the day, the next stock take and the top-up list. Returns what to say about it, and an undo. */
  const putDay = async (day: number, d: Day) => {
    const before = week().days[day]!;
    const book = recipeBook(useRecipes.getState().recipes);
    // What the old dinner is still waiting for was never bought.
    const waiting = (dinnerOf(before, book)?.ings ?? []).map((i) => i.k).filter((k) => isMissing(week(), k, day));
    const change: DayChange = changeDay({ before, after: d, book, cat: useRecipes.getState().cat, ...(await nextStock()), notBought: waiting });
    track('shopped_day_changed', { where: 'home', freed: change.stock.filter((x) => x.q > 0).length, top_up: change.topUp.length });
    set({ week: { ...week(), days: setDay(week().days, day, swapDay(before, d)), ...setMissing(week(), change.topUp, day) } });
    const id = get().weekId;
    persist(async () => {
      await backend().changeDay(id, day, d, change);
      // The stock take (and a plan covering the same day) changed too.
      await usePlan.getState().load(true);
    });
    const undo = async () => {
      const back = undoChange(change, dinnerOf(d, book)?.name ?? '', waiting);
      set({ week: { ...week(), days: setDay(week().days, day, swapDay(swapDay(before, d), before)), ...setMissing(week(), waiting, day) } });
      persist(async () => {
        await backend().changeDay(id, day, before, back);
        await usePlan.getState().load(true);
      });
    };
    return { before, toBuy: change.topUp.length, undo };
  };

  return {
    ...initial,

    async load(force) {
      const today = todayISO();
      const s = get();
      // Once a day unless forced: a failed load waits for "Try again".
      if (!force && s.today === today && s.status !== 'idle') return;
      if (s.status !== 'ready' || s.today !== today) set({ status: 'loading', today });
      try {
        let c: CurrentData | null = null;
        let ahead: CurrentData[] = [];
        // Something changed while it was loading: that copy is out of date, so it loads again.
        for (let saved: typeof queue | null = null; saved !== queue; ) {
          saved = queue;
          await saved;
          [c, ahead] = await Promise.all([
            backend().loadCurrent(today),
            // Home still opens if this fails; the shop keeps what it had.
            backend().loadAhead(today).catch(() => get().ahead),
            useRecipes.getState().load(),
          ]);
        }
        set({ status: 'ready', today, weekId: c?.weekId ?? '', weekStart: c?.weekStart ?? '', week: c?.week ?? null, ahead });
      } catch {
        if (get().status !== 'ready') set({ status: 'error' });
      }
    },

    toggleTop(k) {
      const topped = toggleTopped(week().topped, k);
      set({ week: { ...week(), topped } });
      const on = !!topped[k];
      track('topup_item_ticked', { ticked: on });
      const id = get().weekId;
      persist(() => backend().setTopped(id, k, on));
    },

    toggleAhead(weekId, k) {
      const on = !get().ahead.find((p) => p.weekId === weekId)?.week.topped[k];
      set({ ahead: get().ahead.map((p) => (p.weekId === weekId ? { ...p, week: { ...p.week, topped: { ...p.week.topped, [k]: on } } } : p)) });
      track('topup_item_ticked', { ticked: on });
      persist(() => backend().setTopped(weekId, k, on));
    },

    openPicker: (day) => set({ pickDay: day ?? todayIndex() }),
    closePicker: () => set({ pickDay: null }),

    async pick(meal) {
      const chosen = chosenDay(meal, recipeBook(useRecipes.getState().recipes));
      if (!chosen) return;
      let day = get().pickDay ?? todayIndex();
      set({ pickDay: null });
      if (!get().week) {
        try {
          const c = await backend().startCurrent(get().today || todayISO());
          // The plan being made covers today: it's finished from the Plan tab.
          if (!c) return void router.navigate('/plan');
          set({ status: 'ready', weekId: c.weekId, weekStart: c.weekStart, week: c.week });
          day = todayIndex(c.weekStart);
        } catch {
          return showToast(SAVE_FAILED);
        }
      }
      const tonightPick = day === todayIndex();
      const after = chosen.day;
      const { before, toBuy, undo } = await putDay(day, after);
      track(dayEvent(after.meal), { source: tonightPick ? 'tonight' : 'home', weekday: weekdayIndex(addDays(fromISODate(get().weekStart), day)) });
      showToast(changedToast(dayFullName(get().weekStart, day), before, after, chosen.dinner, toBuy), () => void undo());
    },

    cook() {
      const w = get().week;
      const day = todayIndex();
      const d = w?.days[day];
      const recipe = d?.meal && d.meal !== NO_MEAL ? recipeBook(useRecipes.getState().recipes)[d.meal] : undefined;
      if (!w || !recipe || w.cooked?.[day]) return;
      const id = get().weekId;
      const weekday = weekdayIndex(todayIn());
      const mark = (on: boolean) => {
        set({ week: { ...week(), cooked: { ...week().cooked, [day]: on || undefined } } });
        persist(() => backend().setCooked(id, day, on));
      };
      mark(true);
      track('dinner_cooked', { weekday });
      showToast(`Cooked: ${recipe.name}`, () => {
        mark(false);
        track('dinner_uncooked', { weekday });
      });
    },

    addNewRecipe() {
      const day = get().pickDay ?? todayIndex();
      set({ pickDay: null });
      useRecipes.getState().openAddFor({ ctx: 'cur', day });
      router.navigate('/recipes');
    },

    reset() {
      queue = Promise.resolve();
      set(initial);
    },
  };
});

// A recipe saved from Tonight's "+ Add a new recipe for Thursday" becomes tonight's dinner,
// and you go back to Tonight (prototype).
registerReturn('cur', (rt, recipe) => {
  useCurrent.setState({ pickDay: rt.day });
  void useCurrent
    .getState()
    .pick(recipe.id)
    .then(() => {
      // `pick` showed the picker toast; the save toast replaces it.
      showToast(`Saved and put on ${dayFullName(useCurrent.getState().weekStart, rt.day)}`);
      router.navigate(rt.day === todayIndex() ? '/tonight' : '/');
    });
});
