import AsyncStorage from '@react-native-async-storage/async-storage';

import { addDays, cleanSteps, emptyWeek, mondayOf, newPlanWeek, todayIn, toISODate, type CurrentWeek, type Draft, type PlanWeek, type Recipe } from '@/domain';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '@/domain/seed/prototype';

import type { Backend, CurrentData, PlanData } from './backend';
import { DEMO_LINK_IMPORT, DEMO_PHOTO_IMPORT } from './demoImports';

/** Preview mode: the prototype's sample recipes, kept on this device. */
const KEY = 'preview-recipes-v1';
const PLAN_KEY = 'preview-plan-v1';
const WEEKS_KEY = 'preview-weeks-v1';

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

/** The preview plans next week, starting from the prototype's sample stock take. */
function freshPlan(): StoredPlan {
  return { weekStart: toISODate(addDays(mondayOf(todayIn()), 7)), week: newPlanWeek(LEFTOVERS.map((l) => ({ ...l })), [], REGULARS) };
}

async function readPlan(): Promise<StoredPlan> {
  try {
    const raw = await AsyncStorage.getItem(PLAN_KEY);
    if (raw) {
      const p = JSON.parse(raw) as StoredPlan;
      // A plan left over from an earlier week starts again.
      if (p.weekStart >= toISODate(addDays(mondayOf(todayIn()), 7))) return p;
    }
  } catch {
    // Fall back to a fresh plan.
  }
  return freshPlan();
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

async function changeWeek(weekStart: string, fn: (w: StoredWeek) => StoredWeek) {
  weeks ??= await readWeeks();
  weeks = weeks.map((w) => (w.weekStart === weekStart ? fn(w) : w));
  await save(WEEKS_KEY, weeks);
}

export const demoBackend: Backend = {
  async loadKitchen() {
    cache ??= await read();
    return { cat: CAT, recipes: cache };
  },
  async saveRecipe(draft: Draft) {
    cache ??= await read();
    const id = draft.id ?? `r${Date.now().toString(36)}`;
    const saved: Recipe = { ...draft, id, name: draft.name.trim(), steps: cleanSteps(draft.steps) };
    cache = draft.id ? cache.map((r) => (r.id === id ? saved : r)) : [...cache, saved];
    await write(cache);
    return saved;
  },

  // The preview imports the prototype's sample recipes, after the prototype's pauses.
  async importLink() {
    await wait(900);
    return DEMO_LINK_IMPORT;
  },
  async importPhoto() {
    await wait(1300);
    return DEMO_PHOTO_IMPORT;
  },

  async loadPlan(): Promise<PlanData> {
    plan ??= await readPlan();
    return { weekId: 'preview', weekStart: plan.weekStart, regulars: REGULARS, usual: USUAL.map((d) => ({ ...d })), week: plan.week };
  },
  async setDays(_weekId, days) {
    await changePlan((w) => ({ ...w, days: w.days.map((d, i) => ({ ...(days.find((x) => x.weekday === i)?.day ?? d) })) }));
  },
  async setAnswer(_weekId, k, value) {
    await changePlan((w) => ({ ...w, answers: { ...w.answers, [k]: value ?? undefined } }));
  },
  async addStock(_weekId, item) {
    await changePlan((w) => ({ ...w, extra: [...w.extra, item], answers: { ...w.answers, [item.k]: 'have' } }));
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
  async setFix(_weekId, weekday, choice) {
    await changePlan((w) => ({ ...w, fixes: { ...w.fixes, [weekday]: choice ?? undefined } }));
  },
  async finishPlan(_weekId, { missed, carry, stock }) {
    plan ??= await readPlan();
    const [y, m, d] = plan.weekStart.split('-').map(Number);
    const finished: StoredWeek = { weekStart: plan.weekStart, days: plan.week.days.map((x) => ({ ...x })), missed, topped: {} };
    plan = { weekStart: toISODate(addDays({ y: y!, m: m!, d: d! }, 7)), week: newPlanWeek(stock, carry, REGULARS) };
    weeks ??= await readWeeks();
    // Keep the last few weeks: the one you're in stays on Home until the finished one's Monday.
    weeks = [...weeks.filter((w) => w.weekStart !== finished.weekStart), finished].slice(-3);
    await save(WEEKS_KEY, weeks);
    await save(PLAN_KEY, plan);
  },

  async loadCurrent(monday): Promise<CurrentData | null> {
    weeks ??= await readWeeks();
    let w = weeks.find((x) => x.weekStart === monday);
    // The preview always has a week to show: a new week starts as the sample again.
    if (!w && !weeks.some((x) => x.weekStart > monday)) {
      w = sampleWeek();
      weeks = [...weeks, w].slice(-3);
      await save(WEEKS_KEY, weeks);
    }
    if (!w) return null;
    return { weekId: `preview-${w.weekStart}`, weekStart: w.weekStart, week: { days: w.days.map((d) => ({ ...d })), missed: [...w.missed], topped: { ...w.topped } } };
  },
  async startCurrent(monday) {
    weeks ??= await readWeeks();
    if (!weeks.some((x) => x.weekStart === monday)) {
      weeks = [...weeks, { weekStart: monday, days: emptyWeek(), missed: [], topped: {} }].slice(-3);
      await save(WEEKS_KEY, weeks);
    }
    return demoBackend.loadCurrent(monday);
  },
  async setCurrentDay(weekId, weekday, day) {
    await changeWeek(weekId.replace('preview-', ''), (w) => ({ ...w, days: w.days.map((d, i) => (i === weekday ? { ...day } : d)) }));
  },
  async setTopped(weekId, k, on) {
    await changeWeek(weekId.replace('preview-', ''), (w) => ({ ...w, topped: { ...w.topped, [k]: on || undefined } }));
  },
};

/** For tests: forget the in-memory copy. */
export function resetDemoBackend() {
  cache = null;
  plan = null;
  weeks = null;
}
