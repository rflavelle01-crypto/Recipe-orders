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
  answer as answerStock,
  derivePlanWeek,
  addDays,
  daysBetween,
  freedLine,
  chosenDay,
  dayEvent,
  fromISODate,
  FULLDAYS,
  goToStep,
  isKept,
  freshLeft,
  leftoverStock,
  MAX_PLAN_DAYS,
  MIN_PLAN_DAYS,
  todayIn,
  toISODate,
  weekdayIndex,
  planAction,
  plural,
  REGULAR_PREFIX,
  shoppedNeeds,
  recipeBook,
  setDay,
  stepServes,
  stockItems,
  type Day,
  type PlanStep,
  type PlanWeek,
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
export const NOTHING_USUAL = 'These days are planned, or your usual week has nothing for them';
/** The furthest a plan can start: as far as the calendar goes. */
export const MAX_START_AHEAD = 55;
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
  /** "Finish shop" is being saved. */
  finishing: boolean;
  /** New dates are being saved. */
  dating: boolean;
  /** Planning ahead from Home, step by step (milestone 17). */
  guided: boolean;
  /** The "Add to stock take" sheet. */
  /** Fresh food left over from the shop just finished, to offer use-by dates for. */
  askUseBy: string[];
  stockSheet: boolean;
  /** Who handed the shop over, and who finished it (user ids). */
  handover: Handover;
};

type Actions = {
  load(force?: boolean): Promise<void>;
  /** The plan's dates: first day (ISO) and how many days. */
  setDates(start: string, count: number): Promise<void>;
  /** Plan ahead on Home walks through the steps in order; the tabs on their own don't (milestone 17). */
  setGuided(on: boolean): void;
  /** Going to a step already reached. */
  goTo(step: PlanStep): void;
  /**
   * The Plan calendar: plan a date (ISO, today or later) that isn't a confirmed day outside the
   * plan. The plan takes it in (21 days at most), then the picker opens for it.
   */
  planDate(date: string): Promise<void>;
  /** Puts these dinners on these dates (ISO), taking them into the plan. False if it can't. */
  placeDays(days: { date: string; day: Day }[]): Promise<boolean>;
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
  /** Skip or Done on the use-by dates asked for after a shop. */
  closeUseBy(): void;
  openStockSheet(): void;
  closeStockSheet(): void;
  addStock(k: string): void;
  openPicker(day: number): void;
  closePicker(): void;
  /** A recipe id, or NO_MEAL. */
  pick(meal: string): void;
  serves(day: number, direction: 1 | -1): void;
  /** Usual dinners on those of these dates (ISO; the plan's own unless told) with nothing chosen. */
  loadUsual(dates?: string[]): Promise<void>;
  toggleRegular(k: string): void;
  /** Picker → "+ Add a new recipe for Tuesday". */
  addNewRecipe(): void;
  /** Shop: tick an item (ingredient key or `rg_<regular>`) on or off. */
  tick(key: string): void;
  /** Shop: "Send to shopper". Records the handover; sharing the link is up to the screen. */
  handOver(): Promise<boolean>;
  /** "Finish shop", at any time (agreed): what's ticked is bought, the rest stays on the list. */
  finish(ticks?: { got: number; notGot: number }): Promise<void>;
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
  finishing: false,
  dating: false,
  guided: false,
  stockSheet: false,
  askUseBy: [],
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

  /** The shop starts with the first tick, on sending the list, or from planning ahead. */
  const shopStarted = () => {
    if (week().stepMax < 2) track('shop_started', { mode: 'store' });
  };

  /** A date of the plan, by index. */
  const dateAt = (i: number) => toISODate(addDays(fromISODate(get().weekStart), i));

  /** The dates this plan has something for. Days kept as an earlier plan shopped them are that plan's. */
  const usedDates = () => week().days.flatMap((d, i) => ((d.meal || d.bought) && !isKept(d) ? [dateAt(i)] : []));

  const span = (dates: string[]) => {
    const all = [...dates].sort();
    const start = all[0]!;
    return { start, count: daysBetween(fromISODate(start), fromISODate(all[all.length - 1]!)) + 1 };
  };

  const indexOn = (date: string) => {
    const i = daysBetween(fromISODate(get().weekStart), fromISODate(date));
    return i >= 0 && i < week().days.length ? i : -1;
  };

  /**
   * Takes these dates (today or later) into the plan. It runs from the first day it's needed for to
   * the last, so empty days don't hold it to a week. False if it can't.
   */
  const cover = async (dates: string[]): Promise<boolean> => {
    if (dates.every((d) => indexOn(d) >= 0)) return true;
    const today = toISODate(todayIn());
    if (dates.some((d) => d < today)) return false;
    const { start, count } = span([...usedDates().filter((d) => d >= today), ...dates]);
    if (count > MAX_PLAN_DAYS) {
      showToast(`A plan can run ${MAX_PLAN_DAYS} days at most. Finish this shop first.`);
      return false;
    }
    await get().setDates(start, count);
    return dates.every((d) => indexOn(d) >= 0);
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

  /**
   * If the plan now covers today, it takes over from the one you're in: what that plan's dinners still
   * wait for, on days kept as they were, comes along.
   */
  const stillWaiting = (): string[] => {
    const today = toISODate(todayIn());
    const { week: cur, weekStart } = useCurrent.getState();
    if (!cur || get().weekStart > today || indexOn(today) < 0) return [];
    const book = recipeBook(useRecipes.getState().recipes);
    return week().days.flatMap((d, i) => {
      const at = daysBetween(fromISODate(weekStart), fromISODate(dateAt(i)));
      return dateAt(i) >= today && isKept(d) && cur.days[at]?.meal === d.meal ? shoppedNeeds(cur, at, d, book) : [];
    });
  };

  /** Puts a meal on a day. Returns an undo. */
  const putMeal = (day: number, chosen: Day) => {
    const before = week().days;
    const date = dateAt(day);
    const days = setDay(before, day, chosen);
    putDays(days, [day]);
    track(dayEvent(chosen.meal), { source: 'plan', weekday: weekdayIndex(fromISODate(date)) });
    const changed = days[day]!;
    if (changed.bought && !isKept(changed)) {
      const book = recipeBook(useRecipes.getState().recipes);
      track('shopped_day_changed', { where: 'plan', freed: freedLine(changed, book, useRecipes.getState().cat) ? 1 : 0, top_up: 0 });
    }
    return () => {
      // The plan's dates may have moved since.
      const i = indexOn(date);
      if (i >= 0) putDays(setDay(week().days, i, before[day]!), [i]);
    };
  };

  return {
    ...initial,

    async load(force) {
      if (!force && (get().status === 'loading' || get().status === 'ready')) return;
      // A refresh keeps what's on screen until the new copy arrives.
      if (get().status !== 'ready') set({ status: 'loading' });
      try {
        let p!: Awaited<ReturnType<ReturnType<typeof backend>['loadPlan']>>;
        // Something changed while it was loading: that copy is out of date, so it loads again.
        for (let saved: typeof queue | null = null; saved !== queue; ) {
          saved = queue;
          await saved;
          [p] = await Promise.all([backend().loadPlan(), useRecipes.getState().load()]);
        }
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
      if (await cover([date])) get().openPicker(indexOn(date));
    },

    async placeDays(list) {
      if (!(await cover(list.map((x) => x.date)))) return false;
      let days = week().days;
      for (const x of list) days = setDay(days, indexOn(x.date), { meal: x.day.meal, serves: x.day.serves });
      putDays(days, list.map((x) => indexOn(x.date)));
      return true;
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
        // You tick what's there; the rest is gone (agreed).
        const items = stockItems(w.stock, w.extra);
        const unticked = items.filter((i) => !w.answers[i.k]).map((i) => i.k);
        const have = items.filter((i) => w.answers[i.k] === 'have').length;
        track('stock_take_completed', { have, gone: items.length - have });
        const mark = (value: 'gone' | null) => {
          setWeek({ answers: { ...week().answers, ...Object.fromEntries(unticked.map((k) => [k, value ?? undefined])) } });
          for (const k of unticked) persist(() => backend().setAnswer(id(), k, value));
        };
        changeStep(1);
        if (unticked.length) {
          mark('gone');
          showToast(`${plural(unticked.length, 'item', 'items')} not ticked: counted as gone`, () => mark(null));
        }
      } else if (at === 1) {
        track('week_confirmed', { dinners: view.progress.dinners, items: view.list.length });
        shopStarted();
        changeStep(2);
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

    closeUseBy() {
      const asked = get().askUseBy;
      if (!asked.length) return;
      const stock = get().week?.stock ?? [];
      track('use_by_prompt_closed', { items: asked.length, dated: asked.filter((k) => stock.find((s) => s.k === k)?.useBy).length });
      set({ askUseBy: [] });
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

    openPicker: (day) => set({ pickDay: day }),
    closePicker: () => set({ pickDay: null }),

    pick(meal) {
      const day = get().pickDay;
      if (day === null) return;
      const book = recipeBook(useRecipes.getState().recipes);
      const chosen = chosenDay(meal, book);
      if (!chosen) return;
      const undo = putMeal(day, chosen.day);
      set({ pickDay: null });
      const label = chosen.dinner ?? (chosen.day.meal ? 'no meal needed' : 'not decided yet');
      showToast(`${planDayName(get().weekStart, day)}: ${label}`, undo);
    },

    serves(day, direction) {
      const d = week().days[day]!;
      const serves = stepServes(d.serves, direction);
      if (serves === d.serves) return;
      putDays(setDay(week().days, day, { ...d, serves }), [day]);
      track('serves_changed', { serves });
    },

    async loadUsual(dates) {
      const on = dates ?? week().days.map((_, i) => dateAt(i));
      if (!on.length) return showToast(NOTHING_USUAL);
      if (!(await cover(on))) return;
      // Each empty date gets its weekday's usual dinner. Days with something chosen keep it.
      const fill = on.filter((d) => !week().days[indexOn(d)]!.meal && get().usual[weekdayIndex(fromISODate(d))]?.meal);
      if (!fill.length) return showToast(NOTHING_USUAL);
      const put = (dayOf: (d: string) => Day) => {
        let days = week().days;
        const at = fill.filter((d) => indexOn(d) >= 0);
        for (const d of at) days = setDay(days, indexOn(d), dayOf(d));
        putDays(days, at.map(indexOn));
      };
      put((d) => ({ ...get().usual[weekdayIndex(fromISODate(d))]! }));
      track('usual_week_loaded', { days: fill.length });
      showToast(USUAL_LOADED, () => put(() => ({ meal: null, serves: 2 })));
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

    async finish(ticks) {
      if (get().finishing || get().dating) return;
      const k = kitchen();
      const seen = derivePlanWeek(week(), k);
      const { got, notGot: left } = ticks ?? seen.ticks;
      if (left && !got) return;
      shopStarted();
      track('shop_finished', { got, not_got: left });
      const toast = left ? `Shop finished. ${plural(left, 'item stays', 'items stay')} on your list.` : 'Shop finished';
      if (!seen.progress.dinners) {
        // Household items on their own: there are no days to set, so the list just starts again.
        const bought = Object.keys(week().ticked).filter((key) => key.startsWith(REGULAR_PREFIX) && week().ticked[key]);
        setWeek({ ticked: Object.fromEntries(Object.entries(week().ticked).filter(([key]) => !bought.includes(key))) });
        for (const key of bought) persist(() => backend().setTick(id(), key, false));
        router.navigate('/');
        return showToast(toast);
      }
      set({ finishing: true });
      // Handed over: the planner's Home says the shop is done.
      if (get().handover.by) {
        set({ handover: { ...get().handover, doneBy: myId() } });
        const wid = id();
        persist(() => backend().handOver(wid, 'shop_done'));
      }
      const used = usedDates();
      if (used.length && (used[0] !== get().weekStart || used.length !== week().days.length)) {
        const { start, count } = span(used);
        await get().setDates(start, count);
      }
      const w = week();
      const view = derivePlanWeek(w, k);
      // What isn't ticked stays on the list: for the dinners waiting for it, or carried over again.
      const missed = [...new Set([...view.missing, ...stillWaiting()])];
      const carry = w.carry.filter((c) => !missed.includes(c) && !w.ticked[c] && view.list.some((i) => i.key === c));
      const extras = k.regulars.filter((r) => !r.on && w.regularsOn[r.k] && !w.ticked[REGULAR_PREFIX + r.k]);
      const stock = leftoverStock({ days: w.days, book: view.book, cat: k.cat, pantry: view.pantry, bought: boughtAmounts(view.list, w.ticked, {}, k.cat), useBy: Object.fromEntries(view.items.map((i) => [i.k, i.useBy])) });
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
      const fresh = freshLeft(stock, w.ticked, k.cat);
      await Promise.all([get().load(true), useCurrent.getState().load(true)]);
      // Optional (agreed): dates for the fresh food left over.
      const ask = fresh.filter((key) => get().week?.stock.some((s) => s.k === key));
      if (ask.length) {
        set({ askUseBy: ask });
        track('use_by_prompt_shown', { items: ask.length });
      }
      // A household item added for this shop alone and not got: on the next list too.
      for (const r of extras) if (!week().regularsOn[r.k]) get().toggleRegular(r.k);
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
  usePlan.setState({ pickDay: rt.day });
  const s = usePlan.getState();
  const book = recipeBook(useRecipes.getState().recipes);
  if (book[recipe.id]) s.pick(recipe.id);
  // `pick` showed the picker toast; the save toast replaces it.
  showToast(`Saved and put on ${planDayName(usePlan.getState().weekStart, rt.day)}`);
  router.navigate('/plan');
});
