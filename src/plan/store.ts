/**
 * Plan tab state: the week being planned (steps 1–2 so far), its meal picker and the
 * stock-take ingredient sheet. Changes show at once and are saved in the background, in order.
 */
import { router } from 'expo-router';
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import {
  addStockItem,
  anyAnswered,
  answer as answerStock,
  defaultServes,
  derivePlanWeek,
  FULLDAYS,
  goToStep,
  NO_MEAL,
  openCount,
  plannedCount,
  recipeBook,
  setDay,
  stepServes,
  stockItems,
  type Day,
  type PlanStep,
  type PlanWeek,
  type Recipe,
  type Regular,
  type StockAnswer,
} from '@/domain';
import { registerReturn, SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

export const PLAN_LOAD_FAILED = 'We couldn’t load your plan. Check your connection and try again.';
export const STOCK_SAVED = 'Stock take saved';
export const USUAL_LOADED = 'Usual week loaded';

type State = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  weekId: string;
  /** The plan week's Monday (ISO date). */
  weekStart: string;
  regulars: Regular[];
  usual: Day[];
  week: PlanWeek | null;
  /** The day the meal picker is open for. */
  pickDay: number | null;
  /** The "Add to stock take" sheet. */
  stockSheet: boolean;
};

type Actions = {
  load(force?: boolean): Promise<void>;
  /** Tapping a step already reached in the step bar. */
  goTo(step: PlanStep): void;
  /** The primary action: on to the next step. */
  next(): void;
  /** Stock take → Save: keeps the answers and goes Home. */
  saveStock(): void;
  answer(k: string, value: StockAnswer): void;
  openStockSheet(): void;
  closeStockSheet(): void;
  addStock(k: string): void;
  openPicker(day: number): void;
  closePicker(): void;
  /** A recipe id, or NO_MEAL. */
  pick(meal: string): void;
  serves(day: number, direction: 1 | -1): void;
  loadUsual(): void;
  toggleRegular(k: string): void;
  /** Picker → "+ Add a new recipe for Tuesday". */
  addNewRecipe(): void;
  reset(): void;
};

const initial: State = { status: 'idle', weekId: '', weekStart: '', regulars: [], usual: [], week: null, pickDay: null, stockSheet: false };

let queue: Promise<unknown> = Promise.resolve();

/** Saves run one after another; a failure keeps what's on screen and says so. */
function persist(write: () => Promise<void>) {
  queue = queue
    .then(write)
    .catch(() => showToast(SAVE_FAILED));
}

/** For tests: wait for queued saves. */
export const planSaved = () => queue;

export const usePlan = create<State & Actions>((set, get) => {
  const week = () => get().week!;
  const id = () => get().weekId;
  const kitchen = () => {
    const r = useRecipes.getState();
    return { cat: r.cat, recipes: r.recipes, regulars: get().regulars };
  };

  const setWeek = (patch: Partial<PlanWeek>) => set({ week: { ...week(), ...patch } });

  const changeStep = (step: PlanStep) => {
    const next = goToStep(week().stepMax, step);
    setWeek(next);
    persist(() => backend().setStep(id(), next.step, next.stepMax));
  };

  const putDays = (days: Day[], changed: number[]) => {
    setWeek({ days });
    persist(() => backend().setDays(id(), changed.map((weekday) => ({ weekday, day: days[weekday]! }))));
  };

  /** The first answer or added item of a plan starts the stock take. */
  const maybeStarted = () => {
    const w = week();
    if (!anyAnswered(w.answers)) track('stock_take_started');
  };

  const putMeal = (day: number, meal: Recipe | typeof NO_MEAL, source: 'plan') => {
    const before = week().days;
    const days = setDay(before, day, { meal: meal === NO_MEAL ? NO_MEAL : meal.id, serves: defaultServes(meal) });
    putDays(days, [day]);
    track(meal === NO_MEAL ? 'no_meal_set' : 'day_meal_set', { source, weekday: day });
    return before;
  };

  return {
    ...initial,

    async load(force) {
      if (!force && (get().status === 'loading' || get().status === 'ready')) return;
      set({ status: 'loading' });
      try {
        const [p] = await Promise.all([backend().loadPlan(), useRecipes.getState().load()]);
        set({ status: 'ready', weekId: p.weekId, weekStart: p.weekStart, regulars: p.regulars, usual: p.usual, week: p.week });
      } catch {
        set({ status: 'error' });
      }
    },

    goTo(step) {
      const w = week();
      if (step <= w.stepMax && step !== w.step) changeStep(step);
    },

    next() {
      const w = week();
      const view = derivePlanWeek(w, kitchen());
      if (view.action.disabled) return;
      if (w.step === 0) {
        const items = stockItems(w.stock, w.extra);
        track('stock_take_completed', {
          have: items.filter((i) => w.answers[i.k] === 'have').length,
          gone: items.filter((i) => w.answers[i.k] === 'gone').length,
        });
        changeStep(1);
      } else if (w.step === 1) {
        track('week_confirmed', { dinners: view.progress.dinners, items: view.list.length });
        changeStep(2);
      }
      // Shop and Gaps arrive in milestone 5.
    },

    saveStock() {
      const w = week();
      track('stock_take_saved', { open_count: openCount(stockItems(w.stock, w.extra), w.answers) });
      router.navigate('/');
      showToast(STOCK_SAVED);
    },

    answer(k, value) {
      const w = week();
      if (w.answers[k] !== value) {
        maybeStarted();
        track('stock_item_marked', { value });
      }
      const answers = answerStock(w.answers, k, value);
      setWeek({ answers });
      persist(() => backend().setAnswer(id(), k, answers[k] ?? null));
    },

    openStockSheet: () => set({ stockSheet: true }),
    closeStockSheet: () => set({ stockSheet: false }),

    addStock(k) {
      const w = week();
      maybeStarted();
      const added = addStockItem(w.extra, w.answers, k, useRecipes.getState().cat);
      setWeek(added);
      set({ stockSheet: false });
      track('stock_item_added');
      const item = added.extra[added.extra.length - 1]!;
      persist(() => backend().addStock(id(), item));
    },

    openPicker: (day) => set({ pickDay: day }),
    closePicker: () => set({ pickDay: null }),

    pick(meal) {
      const day = get().pickDay;
      if (day === null) return;
      const book = recipeBook(useRecipes.getState().recipes);
      const recipe = meal === NO_MEAL ? NO_MEAL : book[meal];
      if (!recipe) return;
      const before = putMeal(day, recipe, 'plan');
      set({ pickDay: null });
      const label = recipe === NO_MEAL ? 'no meal needed' : recipe.name;
      showToast(`${FULLDAYS[day]}: ${label}`, () => putDays(before, [day]));
    },

    serves(day, direction) {
      const d = week().days[day]!;
      const serves = stepServes(d.serves, direction);
      if (serves === d.serves) return;
      putDays(setDay(week().days, day, { ...d, serves }), [day]);
      track('serves_changed', { serves });
    },

    loadUsual() {
      const before = week().days;
      const replaced = plannedCount(before) > 0;
      const all = [0, 1, 2, 3, 4, 5, 6];
      putDays(get().usual.map((d) => ({ ...d })), all);
      track('usual_week_loaded', { replaced });
      showToast(USUAL_LOADED, replaced ? () => putDays(before, all) : undefined);
    },

    toggleRegular(k) {
      const on = !week().regularsOn[k];
      setWeek({ regularsOn: { ...week().regularsOn, [k]: on } });
      track('regular_toggled', { on });
      persist(() => backend().setRegular(id(), k, on));
    },

    addNewRecipe() {
      const day = get().pickDay;
      if (day === null) return;
      set({ pickDay: null });
      useRecipes.getState().openAddFor({ ctx: 'plan', day });
      router.navigate('/recipes');
    },

    reset() {
      queue = Promise.resolve();
      set(initial);
    },
  };
});

// A recipe saved from the picker's "+ Add a new recipe for Tuesday" lands on that day.
registerReturn((rt, recipe) => {
  if (rt.ctx !== 'plan' || !usePlan.getState().week) return;
  usePlan.setState({ pickDay: rt.day });
  const s = usePlan.getState();
  const book = recipeBook(useRecipes.getState().recipes);
  if (book[recipe.id]) s.pick(recipe.id);
  // `pick` showed the picker toast; the save toast replaces it.
  showToast(`Saved and put on ${FULLDAYS[rt.day]}`);
  router.navigate('/plan');
});
