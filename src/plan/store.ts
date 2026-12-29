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
  addDays,
  daysBetween,
  formatDay,
  formatRange,
  formatShort,
  freedLine,
  fromISODate,
  FULLDAYS,
  goToStep,
  isKept,
  leftoverStock,
  MAX_PLAN_DAYS,
  MIN_PLAN_DAYS,
  todayIn,
  toISODate,
  weekdayIndex,
  type CalDate,
  NO_MEAL,
  planAction,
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
  setStockQty,
  setStockUseBy,
} from '@/domain';
import { useSession } from '@/auth/session';
import { useCurrent } from '@/current/store';
import type { Handover } from '@/data/backend';
import { registerReturn, SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

export const PLAN_LOAD_FAILED = 'We couldn’t load your plan. Check your connection and try again.';
export const USUAL_LOADED = 'Usual week loaded';
/** The furthest a plan can start: four weeks ahead. */
export const MAX_START_AHEAD = 27;
export const ONLINE_SOON = 'Online ordering is coming soon';
/**
 * After "Done · set the plan". Home shows a finished plan from its first day, so a plan finished
 * ahead of time says when Home will show it: "13–19 Jan is set. Home shows it from Tue 13 Jan."
 */
export const finishedToast = (weekStart: string, count: number, today: CalDate = todayIn()) => {
  const start = fromISODate(weekStart);
  const range = count === 1 ? formatShort(start) : formatRange(start, addDays(start, count - 1));
  const when = weekStart <= toISODate(today) ? 'Home now shows it.' : `Home shows it from ${formatDay(start)}.`;
  return `${range} is set. ${when}`;
};

/** A plan day's full weekday name: "Thursday". */
export const planDayName = (weekStart: string, i: number) => FULLDAYS[weekdayIndex(addDays(fromISODate(weekStart), i))]!;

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
  /** "Done · set the plan" is being saved. */
  finishing: boolean;
  /** New dates are being saved. */
  dating: boolean;
  /** Walking through Next shop from Home (milestone 17). */
  guided: boolean;
  /** The "Add to stock take" sheet. */
  stockSheet: boolean;
  /** Who handed the shop over, and who finished it (user ids). */
  handover: Handover;
};

type Actions = {
  load(force?: boolean): Promise<void>;
  /** The plan's dates: first day (ISO) and how many days. */
  setDates(start: string, count: number): Promise<void>;
  /** Next shop from Home walks through the steps in order; the tabs on their own don't (milestone 17). */
  setGuided(on: boolean): void;
  /** Tapping a step already reached in the step bar. */
  goTo(step: PlanStep): void;
  /**
   * The Plan calendar: plan a date (ISO, today or later) that isn't a confirmed day outside the
   * plan. The plan grows to take it in (21 days at most), then the picker opens for it.
   */
  planDate(date: string): Promise<void>;
  /** My setup: household items and the usual week. */
  saveRegular(item: Omit<Regular, 'k'> & { k?: string }): Promise<boolean>;
  deleteRegular(k: string): Promise<boolean>;
  setUsualDay(weekday: number, day: Day | null): Promise<boolean>;
  /** The primary action of a step (the plan's own step unless told): on to the next one. */
  next(from?: PlanStep): void;
  answer(k: string, value: StockAnswer): void;
  /** Live stock (milestone 13): how much is left. Nothing left marks it Gone. */
  setQty(k: string, q: number): void;
  /** Its use-by date (ISO), or null for none (milestone 18). */
  setUseBy(k: string, useBy: string | null): void;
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
  /** Shop: "Send to shopper". Records the handover; sharing the link is up to the screen. */
  handOver(): Promise<boolean>;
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
  dating: false,
  guided: false,
  stockSheet: false,
  handover: { by: null, doneBy: null },
};

/** The signed-in user's id ('' in the preview). */
export const myId = () => useSession.getState().session?.user.id ?? '';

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

  /** The shop starts with the first tick, on sending the list, or from Next shop. */
  const shopStarted = () => {
    if (week().stepMax < 2) track('shop_started', { mode: 'store' });
  };

  /** The plan's dates without the empty days at either end, or null if there are none to drop. */
  const usedDates = () => {
    const { days } = week();
    const used = days.map((d, i) => (d.meal || d.bought ? i : -1)).filter((i) => i >= 0);
    const lo = used[0] ?? 0;
    const hi = used[used.length - 1] ?? days.length - 1;
    return lo > 0 || hi < days.length - 1 ? { start: toISODate(addDays(fromISODate(get().weekStart), lo)), count: hi - lo + 1 } : null;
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
    track(meal === NO_MEAL ? 'no_meal_set' : 'day_meal_set', { source: swap ? 'gap' : 'plan', weekday: weekdayIndex(addDays(fromISODate(get().weekStart), day)) });
    const changed = days[day]!;
    if (changed.bought && !isKept(changed)) {
      const book = recipeBook(useRecipes.getState().recipes);
      track('shopped_day_changed', { where: 'plan', freed: freedLine(changed, book, useRecipes.getState().cat) ? 1 : 0, top_up: 0 });
    }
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
      // A refresh keeps what's on screen until the new copy arrives.
      if (get().status !== 'ready') set({ status: 'loading' });
      try {
        await queue;
        const [p] = await Promise.all([backend().loadPlan(), useRecipes.getState().load()]);
        set({ status: 'ready', weekId: p.weekId, weekStart: p.weekStart, regulars: p.regulars, usual: p.usual, week: p.week, handover: p.handover ?? initial.handover });
        // A plan not yet shopped can't start in the past: it moves to today, keeping its days' dates.
        const today = toISODate(todayIn());
        if (p.weekStart < today && p.week.stepMax < 2) await get().setDates(today, p.week.days.length);
      } catch {
        if (get().status !== 'ready') set({ status: 'error' });
      }
    },

    async setDates(start, count) {
      const today = todayIn();
      const first = fromISODate(start);
      const ahead = daysBetween(today, first);
      if (ahead < 0 || ahead > MAX_START_AHEAD || count < MIN_PLAN_DAYS || count > MAX_PLAN_DAYS || get().dating) return;
      if (start === get().weekStart && count === week().days.length) return;
      set({ dating: true });
      try {
        await queue;
        await backend().setDates(id(), start, count);
        track('plan_dates_changed', { days: count, starts_in: ahead });
        const p = await backend().loadPlan();
        set({ weekStart: p.weekStart, week: p.week });
      } catch {
        showToast(SAVE_FAILED);
      } finally {
        set({ dating: false });
      }
    },

    setGuided: (guided) => set({ guided }),

    goTo(step) {
      const w = week();
      if (step <= w.stepMax && step !== w.step) changeStep(step);
    },

    async planDate(date) {
      const w = week();
      const start = fromISODate(get().weekStart);
      const at = daysBetween(start, fromISODate(date));
      if (at >= 0 && at < w.days.length) return get().openPicker(at);
      if (date < toISODate(todayIn())) return;
      // Before the plan: it starts earlier. After it: it runs longer. Days keep their dates.
      const first = at < 0 ? date : get().weekStart;
      const count = at < 0 ? w.days.length - at : at + 1;
      if (count > MAX_PLAN_DAYS) return showToast(`A plan can run ${MAX_PLAN_DAYS} days at most. Finish this shop first.`);
      await get().setDates(first, count);
      if (get().weekStart !== first || week().days.length !== count) return;
      get().openPicker(daysBetween(fromISODate(first), fromISODate(date)));
    },

    async saveRegular(item) {
      try {
        const saved = await backend().saveRegular(item);
        const regulars = item.k ? get().regulars.map((r) => (r.k === saved.k ? saved : r)) : [...get().regulars, saved];
        set({ regulars });
        if (!item.k && get().week) setWeek({ regularsOn: { ...week().regularsOn, [saved.k]: saved.on } });
        track('household_item_saved', { is_new: !item.k, on: saved.on });
        return true;
      } catch {
        showToast(SAVE_FAILED);
        return false;
      }
    },

    async deleteRegular(k) {
      try {
        await backend().deleteRegular(k);
        set({ regulars: get().regulars.filter((r) => r.k !== k) });
        track('household_item_deleted');
        return true;
      } catch {
        showToast(SAVE_FAILED);
        return false;
      }
    },

    async setUsualDay(weekday, day) {
      try {
        await backend().setUsualDay(weekday, day);
        set({ usual: get().usual.map((d, i) => (i === weekday ? (day ?? { meal: null, serves: 2 }) : d)) });
        track('usual_day_set', { weekday, cleared: !day });
        return true;
      } catch {
        showToast(SAVE_FAILED);
        return false;
      }
    },

    next(from) {
      if (get().dating) return;
      const w = week();
      const at = from ?? w.step;
      const view = derivePlanWeek(w, kitchen());
      if (planAction({ ...view.progress, step: at }).disabled) return;
      if (at === 0) {
        const items = stockItems(w.stock, w.extra);
        track('stock_take_completed', {
          have: items.filter((i) => w.answers[i.k] === 'have').length,
          gone: items.filter((i) => w.answers[i.k] === 'gone').length,
        });
        changeStep(1);
      } else if (at === 1) {
        track('week_confirmed', { dinners: view.progress.dinners, items: view.list.length });
        shopStarted();
        changeStep(2);
      } else if (at === 2) {
        shopStarted();
        track('shop_finished', { got: view.ticks.got, not_got: view.ticks.notGot });
        // Handed over: the planner's Home says the shop is done.
        if (get().handover.by) {
          set({ handover: { ...get().handover, doneBy: myId() } });
          const wid = id();
          persist(() => backend().handOver(wid, 'shop_done'));
        }
        const dates = usedDates();
        if (dates) void get().setDates(dates.start, dates.count).then(() => changeStep(3));
        else changeStep(3);
      } else void get().finish();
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

    setQty(k, q) {
      const w = week();
      // Nothing left: it's gone (amounts on the list are always more than nothing).
      if (q <= 0) {
        if (w.answers[k] !== 'gone') get().answer(k, 'gone');
        return;
      }
      const before = stockItems(w.stock, w.extra).find((i) => i.k === k)?.q ?? 0;
      maybeStarted();
      setWeek({ ...setStockQty(w.stock, w.extra, k, q), answers: { ...w.answers, [k]: 'have' } });
      persist(() => backend().setStockQty(id(), k, q));
      persist(() => backend().setAnswer(id(), k, 'have'));
      track('stock_qty_changed', { up: q > before });
    },

    setUseBy(k, useBy) {
      const w = week();
      setWeek(setStockUseBy(w.stock, w.extra, k, useBy));
      track('use_by_set', { set: !!useBy });
      persist(() => backend().setStockUseBy(id(), k, useBy));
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
      showToast(`${planDayName(get().weekStart, day)}: ${label}`, undo);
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
      const all = before.map((_, i) => i);
      const start = fromISODate(get().weekStart);
      // Each date gets its weekday's usual dinner. Days already shopped keep what was bought.
      const days = before.map((d, i) => (d.bought ? d : { ...get().usual[weekdayIndex(addDays(start, i))]!, ...(d.bought ? { bought: d.bought } : {}) }));
      putDays(days, all);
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
      // Nothing to confirm first: ticking something is what starts the shop (milestone 17).
      // Household items on their own, with no dinners planned yet, don't.
      if (week().stepMax < 2 && week().days.some((d) => d.meal)) {
        shopStarted();
        changeStep(2);
      }
      const ticked = !week().ticked[key];
      setWeek({ ticked: { ...week().ticked, [key]: ticked || undefined } });
      track('shop_item_ticked', { ticked });
      persist(() => backend().setTick(id(), key, ticked));
    },

    async handOver() {
      try {
        if (week().stepMax < 2) {
          shopStarted();
          changeStep(2);
        }
        await queue;
        await backend().handOver(id(), 'handed_over');
        set({ handover: { by: myId(), doneBy: null } });
        return true;
      } catch {
        showToast(SAVE_FAILED);
        return false;
      }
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
      const stock = leftoverStock({ days: w.days, book: view.book, cat: k.cat, pantry: view.pantry, bought: boughtAmounts(view.list, w.ticked, {}, k.cat), useBy: Object.fromEntries(view.items.map((i) => [i.k, i.useBy])) });
      const toast = finishedToast(get().weekStart, w.days.length);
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
      set({ finishing: false, guided: false });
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
  showToast(`Saved and put on ${planDayName(usePlan.getState().weekStart, rt.day)}`);
  router.navigate(usePlan.getState().week!.step === 3 ? '/shop' : '/plan');
});
