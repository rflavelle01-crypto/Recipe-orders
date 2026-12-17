/**
 * The current week: the finished week you're living in, shown on Home and Tonight.
 * Which week: the finished week that starts on this Monday (agreed, milestone 6). A plan
 * finished early waits for its Monday, so Home keeps showing the week you're in.
 * Changes show at once and are saved in the background, in order.
 */
import { router } from 'expo-router';
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import {
  defaultServes,
  FULLDAYS,
  mondayOf,
  NO_MEAL,
  recipeBook,
  setDay,
  todayIn,
  toggleTopped,
  toISODate,
  weekdayIndex,
  type CurrentWeek,
  type Day,
  type Recipe,
} from '@/domain';
import { registerReturn, SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

export const CURRENT_LOAD_FAILED = 'We couldn’t load this week. Check your connection and try again.';

type State = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** The Monday this was loaded for (ISO date): a new week loads afresh. */
  monday: string;
  weekId: string;
  /** Null when no finished week starts this Monday: "Nothing planned". */
  week: CurrentWeek | null;
  /** Tonight's meal picker is open. */
  picking: boolean;
};

type Actions = {
  /** Loads this week; again if forced, or once Monday comes round. */
  load(force?: boolean): Promise<void>;
  /** Home's top-up list: tick a missed item bought, or untick it. */
  toggleTop(k: string): void;
  openPicker(): void;
  closePicker(): void;
  /** Tonight's picker: a recipe id, or NO_MEAL. With no week yet, this week starts. */
  pick(meal: string): Promise<void>;
  /** Picker → "+ Add a new recipe for Thursday". */
  addNewRecipe(): void;
  reset(): void;
};

const initial: State = { status: 'idle', monday: '', weekId: '', week: null, picking: false };

/** Today's index in the week, 0 = Monday. */
export const todayIndex = () => weekdayIndex(todayIn());
const thisMonday = () => toISODate(mondayOf(todayIn()));

let queue: Promise<unknown> = Promise.resolve();
function persist(write: () => Promise<void>) {
  queue = queue.then(write).catch(() => showToast(SAVE_FAILED));
}

/** For tests: wait for queued saves. */
export const currentSaved = () => queue;

export const useCurrent = create<State & Actions>((set, get) => {
  const week = () => get().week!;

  const putDay = (day: number, d: Day) => {
    set({ week: { ...week(), days: setDay(week().days, day, d) } });
    const id = get().weekId;
    persist(() => backend().setCurrentDay(id, day, d));
  };

  /** Puts a meal on tonight; the toast offers Undo. */
  const putTonight = (meal: Recipe | typeof NO_MEAL) => {
    const day = todayIndex();
    const before = week().days[day]!;
    putDay(day, { meal: meal === NO_MEAL ? NO_MEAL : meal.id, serves: defaultServes(meal) });
    track(meal === NO_MEAL ? 'no_meal_set' : 'day_meal_set', { source: 'tonight', weekday: day });
    return { day, undo: () => putDay(day, before) };
  };

  return {
    ...initial,

    async load(force) {
      const monday = thisMonday();
      const s = get();
      // Once per week unless forced: a failed load waits for "Try again".
      if (!force && s.monday === monday && s.status !== 'idle') return;
      set({ status: 'loading', monday });
      try {
        const [c] = await Promise.all([backend().loadCurrent(monday), useRecipes.getState().load()]);
        set({ status: 'ready', weekId: c?.weekId ?? '', week: c?.week ?? null });
      } catch {
        set({ status: 'error' });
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

    openPicker: () => set({ picking: true }),
    closePicker: () => set({ picking: false }),

    async pick(meal) {
      const recipe = meal === NO_MEAL ? NO_MEAL : recipeBook(useRecipes.getState().recipes)[meal];
      if (!recipe) return;
      set({ picking: false });
      if (!get().week) {
        try {
          const c = await backend().startCurrent(get().monday || thisMonday());
          // The plan week starts this Monday: it's finished from the Plan tab.
          if (!c) return void router.navigate('/plan');
          set({ status: 'ready', weekId: c.weekId, week: c.week });
        } catch {
          return showToast(SAVE_FAILED);
        }
      }
      const { day, undo } = putTonight(recipe);
      showToast(`${FULLDAYS[day]}: ${recipe === NO_MEAL ? 'no meal needed' : recipe.name}`, undo);
    },

    addNewRecipe() {
      set({ picking: false });
      useRecipes.getState().openAddFor({ ctx: 'cur', day: todayIndex() });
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
  void useCurrent
    .getState()
    .pick(recipe.id)
    .then(() => {
      // `pick` showed the picker toast; the save toast replaces it.
      showToast(`Saved and put on ${FULLDAYS[rt.day]}`);
      router.navigate('/tonight');
    });
});
