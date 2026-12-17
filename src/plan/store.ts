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
  boughtAmounts,
  chooseFix,
  finishPlan,
  answer as answerStock,
  defaultServes,
  derivePlanWeek,
  FULLDAYS,
  formatShort,
  goToStep,
  leftoverStock,
  mondayOf,
  todayIn,
  toISODate,
  type CalDate,
  NO_MEAL,
  openCount,
  plannedCount,
  recipeBook,
  setDay,
  stepServes,
  stockItems,
  type Day,
  type Fixes,
  type GapChoice,
  type PlanStep,
  type PlanWeek,
  type Recipe,
  type Regular,
  type StockAnswer,
} from '@/domain';
import { useCurrent } from '@/current/store';
import { registerReturn, SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

export const PLAN_LOAD_FAILED = 'We couldn’t load your plan. Check your connection and try again.';
export const STOCK_SAVED = 'Stock take saved';
export const USUAL_LOADED = 'Usual week loaded';
export const ONLINE_SOON = 'Online ordering is coming soon';
/**
 * After "Done · set this week". Home switches to a finished week on its Monday (agreed,
 * milestone 6), so a week finished ahead of time says when Home will show it.
 */
export const finishedToast = (weekStart: string, today: CalDate = todayIn()) => {
  const [y, m, d] = weekStart.split('-').map(Number);
  const when = weekStart <= toISODate(mondayOf(today)) ? 'Home now shows it.' : 'Home shows it from Monday.';
  return `Week of ${formatShort({ y: y!, m: m!, d: d! })} is set. ${when}`;
};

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
  /** Swapping a dinner from a gap card: ranks meals by what you've got, and marks the day swapped. */
  pickFix: boolean;
  /** "Done · set this week" is being saved. */
  finishing: boolean;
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
  /** Shop: tick an item (ingredient key or `rg_<regular>`) on or off. */
  tick(key: string): void;
  /** Shop: the greyed-out Online mode. */
  online(): void;
  /** Gaps: Buy later / Cook without (tap again to clear). */
  fix(day: number, choice: Exclude<GapChoice, 'swapped'>): void;
  /** Gaps: Swap meal opens the picker in fix mode. */
  openSwap(day: number): void;
  /** Gaps: "Done · set this week". */
  finish(): Promise<void>;
  reset(): void;
};

const initial: State = {
  status: 'idle',
  weekId: '',
  weekStart: '',
  regulars: [],
  usual: [],
  week: null,
  pickDay: null,
  pickFix: false,
  finishing: false,
  stockSheet: false,
};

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

  const putFixes = (fixes: Fixes, day: number) => {
    setWeek({ fixes });
    persist(() => backend().setFix(id(), day, fixes[day] ?? null));
  };

  /** Puts a meal on a day; from a gap card it also marks the day swapped. Returns an undo. */
  const putMeal = (day: number, meal: Recipe | typeof NO_MEAL, swap: boolean) => {
    const before = { days: week().days, fixes: week().fixes };
    const days = setDay(before.days, day, { meal: meal === NO_MEAL ? NO_MEAL : meal.id, serves: defaultServes(meal) });
    putDays(days, [day]);
    track(meal === NO_MEAL ? 'no_meal_set' : 'day_meal_set', { source: swap ? 'gap' : 'plan', weekday: day });
    if (swap) {
      putFixes({ ...before.fixes, [day]: 'swapped' }, day);
      track('gap_resolved', { choice: 'swapped' });
    }
    return () => {
      putDays(before.days, [day]);
      if (swap) putFixes(before.fixes, day);
    };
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
        if (w.stepMax < 2) track('shop_started', { mode: 'store' });
        changeStep(2);
      } else if (w.step === 2) {
        track('shop_finished', { got: view.ticks.got, not_got: view.ticks.notGot });
        changeStep(3);
      } else void get().finish();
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

    openPicker: (day) => set({ pickDay: day, pickFix: false }),
    closePicker: () => set({ pickDay: null, pickFix: false }),

    pick(meal) {
      const day = get().pickDay;
      if (day === null) return;
      const book = recipeBook(useRecipes.getState().recipes);
      const recipe = meal === NO_MEAL ? NO_MEAL : book[meal];
      if (!recipe) return;
      const undo = putMeal(day, recipe, get().pickFix);
      set({ pickDay: null, pickFix: false });
      const label = recipe === NO_MEAL ? 'no meal needed' : recipe.name;
      showToast(`${FULLDAYS[day]}: ${label}`, undo);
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
      set({ pickDay: null, pickFix: false });
      useRecipes.getState().openAddFor({ ctx: 'plan', day });
      router.navigate('/recipes');
    },

    tick(key) {
      const ticked = !week().ticked[key];
      setWeek({ ticked: { ...week().ticked, [key]: ticked || undefined } });
      track('shop_item_ticked', { ticked });
      persist(() => backend().setTick(id(), key, ticked));
    },

    online() {
      track('online_coming_soon_tapped');
      showToast(ONLINE_SOON);
    },

    fix(day, choice) {
      const fixes = chooseFix(week().fixes, day, choice);
      if (fixes[day]) track('gap_resolved', { choice });
      putFixes(fixes, day);
    },

    openSwap: (day) => set({ pickDay: day, pickFix: true }),

    async finish() {
      const w = week();
      const k = kitchen();
      const view = derivePlanWeek(w, k);
      if (view.progress.unresolved || get().finishing) return;
      const { carry, missed } = finishPlan(view.gaps, w.fixes);
      const stock = leftoverStock({ days: w.days, book: view.book, cat: k.cat, pantry: view.pantry, bought: boughtAmounts(view.list, w.ticked, {}, k.cat) });
      const toast = finishedToast(get().weekStart);
      set({ finishing: true });
      try {
        await queue;
        await backend().finishPlan(id(), { missed, carry, stock });
      } catch {
        set({ finishing: false });
        showToast(SAVE_FAILED);
        return;
      }
      track('plan_finished', { dinners: view.progress.dinners, missed: missed.length, carried: carry.length });
      router.navigate('/');
      showToast(toast);
      set({ finishing: false });
      await Promise.all([get().load(true), useCurrent.getState().load(true)]);
    },

    reset() {
      queue = Promise.resolve();
      set(initial);
    },
  };
});

// A recipe saved from the picker's "+ Add a new recipe for Tuesday" lands on that day.
registerReturn('plan', (rt, recipe) => {
  if (!usePlan.getState().week) return;
  // From the Gaps step, the new recipe counts as a swap (prototype).
  usePlan.setState({ pickDay: rt.day, pickFix: usePlan.getState().week!.step === 3 });
  const s = usePlan.getState();
  const book = recipeBook(useRecipes.getState().recipes);
  if (book[recipe.id]) s.pick(recipe.id);
  // `pick` showed the picker toast; the save toast replaces it.
  showToast(`Saved and put on ${FULLDAYS[rt.day]}`);
  router.navigate('/plan');
});
