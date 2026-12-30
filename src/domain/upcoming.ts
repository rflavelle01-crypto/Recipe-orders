/**
 * The days ahead, whichever plan each belongs to (agreed after milestone 18). One answer for Home's
 * "Coming up", "days to plan", choosing a day for a dinner, and swapping two days.
 *
 * Finished plans can overlap: the one finished last wins. The plan being made may cover a shopped
 * day too: the day is the plan's once it's been changed there.
 */
import type { AheadPlan } from './ahead';
import { shoppedNeeds, planNeeds } from './ready';
import { addDays, DAYS, daysBetween, formatDay, fromISODate, mondayOf, toISODate, weekdayIndex, type CalDate } from './dates';
import type { Catalogue, Day, Pantry, RecipeBook } from './types';
import { dinnerOf, isKept, isSwapped, isSwappedInPlan, scaledQty, shortLabel } from './week';
import { recipeFit } from './picker';
import { listJoin, plural } from './format';

/** confirmed: shopped, everything in. part: shopped, but something's still to buy. */
export type DayStatus = 'confirmed' | 'part' | 'swapped' | 'planned' | 'none';

export type UpcomingDay = {
  iso: string;
  date: CalDate;
  /** Null when no plan covers the date. */
  day: Day | null;
  status: DayStatus;
  /** shopped: a finished plan's day (`weekId`). plan: the plan being made. new: in no plan yet. */
  source: 'shopped' | 'plan' | 'new';
  weekId?: string;
  /** Its place in its plan, or -1. */
  index: number;
  cooked: boolean;
  /** What a shopped day's dinner is still waiting for. */
  waiting: string[];
};

/** A shopped day's dinner says Shopped only when everything's in; with nothing bought for it, it's still just planned. */
export function shoppedStatus(day: Day, waiting: readonly string[], book: RecipeBook): DayStatus {
  if (!day.meal) return 'none';
  if (!waiting.length) return 'confirmed';
  const ings = dinnerOf(day, book)?.ings ?? [];
  return ings.every((i) => waiting.includes(i.k)) ? 'planned' : 'part';
}

export type UpcomingInput = {
  today: CalDate;
  /** Finished plans not over yet, in the order they were finished. */
  shopped: readonly AheadPlan[];
  /** The plan being made. */
  plan: { weekStart: string; days: readonly Day[] } | null;
  book: RecipeBook;
  /** How many days, today included. */
  count: number;
};

/** "Days to plan" looks this far ahead, today included: every weekday once. */
export const PLAN_AHEAD_DAYS = 7;

const indexOf = (p: { weekStart: string; days: readonly Day[] } | null, date: CalDate) => {
  if (!p?.weekStart) return -1;
  const i = daysBetween(fromISODate(p.weekStart), date);
  return i >= 0 && i < p.days.length ? i : -1;
};

export function upcoming({ today, shopped, plan, book, count }: UpcomingInput): UpcomingDay[] {
  return Array.from({ length: count }, (_, n): UpcomingDay => {
    const date = addDays(today, n);
    const base = { iso: toISODate(date), date, cooked: false, waiting: [] };
    const pi = indexOf(plan, date);
    const planned = pi >= 0 ? plan!.days[pi]! : null;
    const w = [...shopped].reverse().find((x) => indexOf({ weekStart: x.weekStart, days: x.week.days }, date) >= 0);
    // Changed in the plan being made, or in no finished plan: it's the plan's.
    if (planned && (!w || (!!planned.bought && !isKept(planned)) || (!!planned.meal && !planned.bought))) {
      return { ...base, day: planned, index: pi, source: 'plan', status: isSwappedInPlan(planned) ? 'swapped' : !planned.meal ? 'none' : planned.bought ? 'confirmed' : 'planned' };
    }
    if (!w) return { ...base, day: null, index: -1, source: 'new', status: 'none' };
    const index = indexOf({ weekStart: w.weekStart, days: w.week.days }, date);
    const day = w.week.days[index]!;
    const cooked = !!w.week.cooked?.[index];
    const waiting = shoppedNeeds(w.week, index, day, book);
    return { ...base, day, index, source: 'shopped', weekId: w.weekId, cooked, waiting, status: isSwapped(day) ? 'swapped' : shoppedStatus(day, cooked ? [] : waiting, book) };
  });
}

/** Days with nothing chosen, cleared days included. "No meal needed" counts as chosen. */
export function daysToPlan(days: readonly UpcomingDay[]): UpcomingDay[] {
  return days.filter((d) => !d.day?.meal);
}

/** "today", "Sat", and "Mon 21 Dec" once it isn't this week (Monday to Sunday). */
export function dayLabels(days: readonly UpcomingDay[], today: CalDate): string[] {
  const next = toISODate(addDays(mondayOf(today), 7));
  return days.map((d) => (d.iso === toISODate(today) ? 'today' : d.iso < next ? DAYS[weekdayIndex(d.date)]! : formatDay(d.date)));
}

/** Home's "Coming up": the next dinners after today. */
export function nextDinners(days: readonly UpcomingDay[], today: CalDate, book: RecipeBook, count = 3): UpcomingDay[] {
  return days.filter((d) => d.iso > toISODate(today) && d.day && dinnerOf(d.day, book)).slice(0, count);
}

/** What was bought for a shopped day's dinner, scaled. Nothing for any other day. */
export function boughtFood(d: UpcomingDay, book: RecipeBook): Pantry {
  const m = d.source === 'shopped' && d.day ? dinnerOf(d.day, book) : null;
  const out: Pantry = {};
  for (const ing of m?.ings ?? []) if (!d.waiting.includes(ing.k)) out[ing.k] = (out[ing.k] ?? 0) + scaledQty(ing.q, d.day!.serves, m!.base);
  return out;
}

export type SameFood = { id: string; name: string; note: string };

/**
 * Other dinners for food already bought: the most of it used first, then the least to buy.
 * `left`: what's at home and free. `not`: dinners already coming up.
 */
export function sameFood({ food, left, book, cat, not, count = 5 }: { food: Pantry; left: Pantry; book: RecipeBook; cat: Catalogue; not: ReadonlySet<string>; count?: number }): SameFood[] {
  const have: Pantry = { ...left };
  for (const [k, q] of Object.entries(food)) have[k] = Math.max(0, have[k] ?? 0) + q;
  return Object.values(book)
    .filter((r) => !not.has(r.id))
    .map((r) => ({ r, uses: [...new Set(r.ings.map((i) => i.k))].filter((k) => food[k]), buy: recipeFit(r, have, cat).missing.length }))
    .filter((x) => x.uses.length)
    .sort((a, b) => b.uses.length - a.uses.length || a.buy - b.buy)
    .slice(0, count)
    .map(({ r, uses, buy }) => ({
      id: r.id,
      name: r.name,
      note: `Uses ${uses.length > 3 ? plural(uses.length, 'thing', 'things') : listJoin(uses.map((k) => shortLabel(cat, k)))} · ${buy ? `${buy} to buy` : 'nothing to buy'}`,
    }));
}

/**
 * Buy first: what tonight's and tomorrow's dinners need, ticked or not, so a row stays put while you
 * shop. `days`: from `upcoming`, today first.
 */
export function buyFirst({ days, shopped, plan, book, pantry }: { days: readonly UpcomingDay[]; shopped: readonly AheadPlan[]; plan: readonly Day[]; book: RecipeBook; pantry: Pantry }): Set<string> {
  const needs = planNeeds({ days: plan, book, pantry, ticked: {} });
  const out = new Set<string>();
  for (const d of days.slice(0, 2)) {
    if (d.cooked || !d.day) continue;
    const w = d.source === 'shopped' ? shopped.find((x) => x.weekId === d.weekId) : undefined;
    for (const k of w ? shoppedNeeds({ ...w.week, topped: {} }, d.index, d.day, book) : d.source === 'plan' ? needs[d.index]! : []) out.add(k);
  }
  return out;
}
