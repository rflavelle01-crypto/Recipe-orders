import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  addDays,
  cleanSteps,
  daysBetween,
  fromISODate,
  mondayOf,
  newPlanWeek,
  todayIn,
  toISODate,
  type CurrentWeek,
  type Day,
  type Draft,
  type PlanWeek,
  type Recipe,
  type Regular,
  type StockSeed,
  setMissing,
  setStockQty,
  setStockUseBy,
  slugOf,
  swapDay,
  type Catalogue,
} from '@/domain';
import { GROCERIES } from '@/domain/seed/groceries';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '@/domain/seed/prototype';

import type { Backend, ConfirmedDay, CurrentData, Feature, PlanData } from './backend';
import { DEMO_LINK_IMPORT, DEMO_PHOTO_IMPORT } from './demoImports';

/** Preview mode: the prototype's sample recipes, kept on this device. */
const KEY = 'preview-recipes-v1';
const PLAN_KEY = 'preview-plan-v1';
const WEEKS_KEY = 'preview-weeks-v1';

const OWN_KEY = 'preview-ingredients-v1';
const requests = new Set<Feature>();
let own: Catalogue | null = null;

async function readOwn(): Promise<Catalogue> {
  try {
    return JSON.parse((await AsyncStorage.getItem(OWN_KEY)) ?? '{}') as Catalogue;
  } catch {
    return {};
  }
}

async function read(): Promise<Recipe[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Recipe[];
  } catch {
    // Storage can be unavailable (e.g. a sandboxed frame): fall back to the samples.
  }
  return MEALS.map((m) => ({ ...m, ings: m.ings.map((i) => ({ ...i })), steps: [...m.steps] }));
}

async function write(recipes: Recipe[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(recipes));
  } catch {
    // Keep working in memory.
  }
}

let cache: Recipe[] | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type StoredPlan = { weekStart: string; week: PlanWeek };
let plan: StoredPlan | null = null;

const todayISO = () => toISODate(todayIn());
const iso = (start: string, i: number) => toISODate(addDays(fromISODate(start), i));
const endOf = (w: { weekStart: string; days: unknown[] }) => iso(w.weekStart, w.days.length - 1);

/** The preview plans next week, starting from the prototype's sample stock take. The spinach is due the day after tomorrow. */
function freshPlan(): StoredPlan {
  return { weekStart: toISODate(addDays(mondayOf(todayIn()), 7)), week: newPlanWeek(LEFTOVERS.map((l) => ({ ...l, ...(l.k === 'spinach' ? { useBy: toISODate(addDays(todayIn(), 2)) } : {}) })), [], REGULARS) };
}

async function readPlan(): Promise<StoredPlan> {
  try {
    const raw = await AsyncStorage.getItem(PLAN_KEY);
    if (raw) {
      const p = JSON.parse(raw) as StoredPlan;
      // A plan left over from an earlier week starts again.
      if (p.weekStart >= todayISO()) return p;
    }
  } catch {
    // Fall back to a fresh plan.
  }
  return freshPlan();
}

/** The finished plan, newest first, that covers a date. */
function covering(date: string): StoredWeek | undefined {
  return [...(weeks ?? [])].reverse().find((w) => w.weekStart <= date && endOf(w) >= date);
}

/** A plan's days for new dates (as set_plan_dates does): days keep their dates; new ones take a finished plan's dinner as bought. */
function moveDays(p: StoredPlan, start: string, count: number): PlanWeek {
  const shift = daysBetween(fromISODate(p.weekStart), fromISODate(start));
  const days: Day[] = Array.from({ length: count }, (_, i) => {
    const old = p.week.days[i + shift];
    if (old) return { ...old };
    const date = iso(start, i);
    const w = covering(date);
    const d = w?.days[daysBetween(fromISODate(w.weekStart), fromISODate(date))];
    return d?.meal ? { meal: d.meal, serves: d.serves, bought: { meal: d.meal, serves: d.serves } } : { meal: null, serves: 2 };
  });
  return { ...p.week, days };
}

/** Adds (or takes away) amounts on the plan's stock take; added rows are marked Have. */
function applyStock(w: PlanWeek, rows: StockSeed[]): PlanWeek {
  let stock = [...w.stock];
  let extra = [...w.extra];
  const answers = { ...w.answers };
  for (const r of rows) {
    const inStock = stock.find((x) => x.k === r.k);
    const inExtra = extra.find((x) => x.k === r.k);
    const row = inStock ?? inExtra;
    if (row) {
      // Used up before, and now some has come back: only what came back is there.
      const q = (r.q > 0 && answers[r.k] === 'gone' ? 0 : row.q) + r.q;
      if (r.q > 0) answers[r.k] = 'have';
      const put = (list: StockSeed[]) => (q > 0 ? list.map((x) => (x.k === r.k ? { ...x, q } : x)) : list.filter((x) => x.k !== r.k));
      if (inStock) stock = put(stock);
      else extra = put(extra);
    } else if (r.q > 0) {
      stock = [...stock, { ...r }];
      answers[r.k] = 'have';
    }
  }
  return { ...w, stock, extra, answers };
}

const SETUP_KEY = 'preview-setup-v1';
/** The preview's household items and usual week, changed from My setup. */
type Setup = { regulars: Regular[]; usual: Day[] };
let setup: Setup | null = null;

async function readSetup(): Promise<Setup> {
  try {
    const raw = await AsyncStorage.getItem(SETUP_KEY);
    if (raw) return JSON.parse(raw) as Setup;
  } catch {
    // Fall back to the samples.
  }
  return { regulars: REGULARS.map((r) => ({ ...r })), usual: USUAL.map((d) => ({ ...d })) };
}

async function changeSetup(fn: (s: Setup) => Setup) {
  setup ??= await readSetup();
  setup = fn(setup);
  await save(SETUP_KEY, setup);
}

async function save(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep working in memory.
  }
}

async function changePlan(fn: (w: PlanWeek) => PlanWeek) {
  plan ??= await readPlan();
  plan = { ...plan, week: fn(plan.week) };
  await save(PLAN_KEY, plan);
}

/** A finished week, kept on this device. */
type StoredWeek = CurrentWeek & { weekStart: string };
let weeks: StoredWeek[] | null = null;

/**
 * The preview starts part-way through a week, as the prototype does: this week is the usual
 * week, and coconut milk was missed in the shop.
 */
function sampleWeek(): StoredWeek {
  return { weekStart: toISODate(mondayOf(todayIn())), days: USUAL.map((d) => ({ ...d })), missed: ['coconut'], topped: {} };
}

async function readWeeks(): Promise<StoredWeek[]> {
  try {
    const raw = await AsyncStorage.getItem(WEEKS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as StoredWeek[];
      if (list.length) return list;
    }
  } catch {
    // Fall back to the sample week.
  }
  return [sampleWeek()];
}

async function changeWeek(n: number, fn: (w: StoredWeek) => StoredWeek) {
  weeks ??= await readWeeks();
  weeks = weeks.map((w, i) => (i === n ? fn(w) : w));
  await save(WEEKS_KEY, weeks);
}

const toCurrent = (w: StoredWeek, n: number): CurrentData => ({
  weekId: `preview-${w.weekStart}-${n}`,
  weekStart: w.weekStart,
  week: { days: w.days.map((d) => ({ ...d })), missed: [...w.missed], topped: { ...w.topped }, missedDays: { ...w.missedDays }, cooked: { ...w.cooked } },
});

export const demoBackend: Backend = {
  async loadKitchen() {
    cache ??= await read();
    own ??= await readOwn();
    return { cat: { ...CAT, ...GROCERIES, ...own }, recipes: cache };
  },
  async saveRecipe(draft: Draft) {
    cache ??= await read();
    const id = draft.id ?? `r${Date.now().toString(36)}`;
    const saved: Recipe = { ...draft, id, name: draft.name.trim(), steps: cleanSteps(draft.steps) };
    cache = draft.id ? cache.map((r) => (r.id === id ? saved : r)) : [...cache, saved];
    await write(cache);
    return saved;
  },

  async addIngredient(item) {
    own ??= await readOwn();
    const k = `own-${slugOf(item.label)}`;
    own = { ...own, [k]: own[k] ?? item };
    await AsyncStorage.setItem(OWN_KEY, JSON.stringify(own)).catch(() => undefined);
    return { k, item: own[k]! };
  },

  async setRating(id, rating) {
    cache ??= await read();
    cache = cache.map((r) => (r.id === id ? { ...r, rating } : r));
    await write(cache);
  },

  // The preview imports the prototype's sample recipes, after the prototype's pauses.
  async importLink() {
    await wait(900);
    return DEMO_LINK_IMPORT;
  },
  async findIdeas(have) {
    await wait(1500);
    // The preview can't search the web: sample ideas, any of which imports the sample recipe.
    const uses = have.slice(0, 2);
    return [
      { name: 'Chorizo and spinach pasta', url: 'https://example.com/recipes/chorizo-spinach-pasta', site: 'example.com', minutes: 25, uses },
      { name: 'Halloumi and pepper traybake', url: 'https://example.com/recipes/halloumi-traybake', site: 'example.com', minutes: 40, uses: uses.slice(0, 1) },
      { name: 'Quick bean chilli', url: 'https://example.com/recipes/bean-chilli', site: 'example.com', minutes: 30, uses: [] },
    ];
  },
  async requestedFeatures() {
    return [...requests];
  },
  async requestFeature(feature) {
    requests.add(feature);
  },
  async importPhoto() {
    await wait(1300);
    return DEMO_PHOTO_IMPORT;
  },

  async loadPlan(): Promise<PlanData> {
    plan ??= await readPlan();
    setup ??= await readSetup();
    return { weekId: 'preview', weekStart: plan.weekStart, regulars: setup.regulars.map((r) => ({ ...r })), usual: setup.usual.map((d) => ({ ...d })), week: plan.week };
  },
  async setDays(_weekId, days) {
    await changePlan((w) => ({ ...w, days: w.days.map((d, i) => ({ ...(days.find((x) => x.weekday === i)?.day ?? d) })) }));
  },
  async setDates(_weekId, start, count) {
    plan ??= await readPlan();
    weeks ??= await readWeeks();
    plan = { weekStart: start, week: moveDays(plan, start, count) };
    await save(PLAN_KEY, plan);
  },
  // The preview has no one to hand over to.
  async handOver() {},
  async setAnswer(_weekId, k, value) {
    await changePlan((w) => ({ ...w, answers: { ...w.answers, [k]: value ?? undefined } }));
  },
  async addStock(_weekId, item) {
    await changePlan((w) => ({ ...w, extra: [...w.extra, item], answers: { ...w.answers, [item.k]: 'have' } }));
  },
  async setStockQty(_weekId, k, q) {
    await changePlan((w) => ({ ...w, ...setStockQty(w.stock, w.extra, k, q) }));
  },
  async setStockUseBy(_weekId, k, useBy) {
    await changePlan((w) => ({ ...w, ...setStockUseBy(w.stock, w.extra, k, useBy) }));
  },
  async setRegular(_weekId, k, on) {
    await changePlan((w) => ({ ...w, regularsOn: { ...w.regularsOn, [k]: on } }));
  },
  async setStep(_weekId, step, stepMax) {
    await changePlan((w) => ({ ...w, step: step as PlanWeek['step'], stepMax: stepMax as PlanWeek['stepMax'] }));
  },
  async setTick(_weekId, key, ticked) {
    await changePlan((w) => ({ ...w, ticked: { ...w.ticked, [key]: ticked || undefined } }));
  },
  async finishPlan(_weekId, { missed, carry, stock }) {
    plan ??= await readPlan();
    const finished: StoredWeek = { weekStart: plan.weekStart, days: plan.week.days.map(({ meal, serves }) => ({ meal, serves })), missed, topped: {} };
    const next = endOf(finished) >= todayISO() ? iso(endOf(finished), 1) : todayISO();
    plan = { weekStart: next, week: newPlanWeek(stock, carry, REGULARS, finished.days.length) };
    weeks ??= await readWeeks();
    // Keep the last few plans, newest last: the one you're in stays on Home until the finished one starts.
    weeks = [...weeks, finished].slice(-4);
    await save(WEEKS_KEY, weeks);
    await save(PLAN_KEY, plan);
  },

  async loadCalendar(from, to) {
    weeks ??= await readWeeks();
    const out = new Map<string, ConfirmedDay>();
    weeks.forEach((w, n) => {
      w.days.forEach((day, index) => {
        const date = iso(w.weekStart, index);
        if (date >= from && date <= to) out.set(date, { date, weekId: `preview-${w.weekStart}-${n}`, index, day: { ...day } });
      });
    });
    return [...out.values()];
  },

  async saveRegular(item) {
    const saved: Regular = { ...item, k: item.k ?? `own-${Date.now().toString(36)}`, label: item.label.trim(), packLabel: item.packLabel.trim() };
    await changeSetup((s) => ({ ...s, regulars: item.k ? s.regulars.map((r) => (r.k === item.k ? saved : r)) : [...s.regulars, saved] }));
    if (!item.k) await changePlan((w) => ({ ...w, regularsOn: { ...w.regularsOn, [saved.k]: saved.on } }));
    return saved;
  },
  async deleteRegular(k) {
    await changeSetup((s) => ({ ...s, regulars: s.regulars.filter((r) => r.k !== k) }));
  },
  async setUsualDay(weekday, day) {
    await changeSetup((s) => ({ ...s, usual: s.usual.map((d, i) => (i === weekday ? (day ? { ...day } : { meal: null, serves: 2 }) : d)) }));
  },

  async loadCurrent(today): Promise<CurrentData | null> {
    weeks ??= await readWeeks();
    let w = covering(today);
    // The preview always has something to show: with nothing planned ahead, the sample starts again.
    if (!w && !weeks.some((x) => x.weekStart > today)) {
      w = sampleWeek();
      weeks = [...weeks, w].slice(-4);
      await save(WEEKS_KEY, weeks);
    }
    if (!w) return null;
    return toCurrent(w, weeks.indexOf(w));
  },
  async loadAhead(today) {
    weeks ??= await readWeeks();
    return weeks.map(toCurrent).filter((_, n) => endOf(weeks![n]!) >= today);
  },
  async startCurrent(today) {
    weeks ??= await readWeeks();
    plan ??= await readPlan();
    if (!covering(today)) {
      if (plan.weekStart <= today && iso(plan.weekStart, plan.week.days.length - 1) >= today) return null;
      weeks = [...weeks, { weekStart: today, days: [{ meal: null, serves: 2 }], missed: [], topped: {} }].slice(-4);
      await save(WEEKS_KEY, weeks);
    }
    return demoBackend.loadCurrent(today);
  },
  async changeDay(weekId, index, day, change) {
    weeks ??= await readWeeks();
    plan ??= await readPlan();
    const n = Number(weekId.split('-').pop());
    const w = weeks[n];
    if (!w) return;
    const list = setMissing(w, change.topUp, index);
    weeks = weeks.map((x, i) => (i === n ? { ...x, days: x.days.map((d, j) => (j === index ? swapDay(d, { meal: day.meal, serves: day.serves }) : d)), ...list } : x));
    let week = applyStock(plan.week, change.stock);
    const p = daysBetween(fromISODate(plan.weekStart), addDays(fromISODate(w.weekStart), index));
    if (week.days[p]) week = { ...week, days: week.days.map((d, j) => (j === p ? { ...weeks![n]!.days[index]!, bought: { meal: day.meal, serves: day.serves } } : d)) };
    plan = { ...plan, week };
    await save(WEEKS_KEY, weeks);
    await save(PLAN_KEY, plan);
  },
  async setCooked(weekId, index, on) {
    await changeWeek(Number(weekId.split('-').pop()), (w) => ({ ...w, cooked: { ...w.cooked, [index]: on || undefined } }));
  },
  async setTopped(weekId, k, on) {
    await changeWeek(Number(weekId.split('-').pop()), (w) => ({ ...w, topped: { ...w.topped, [k]: on || undefined } }));
  },
};

/** For tests: forget the in-memory copy. */
export function resetDemoBackend() {
  cache = null;
  plan = null;
  weeks = null;
  setup = null;
  requests.clear();
  own = null;
}
