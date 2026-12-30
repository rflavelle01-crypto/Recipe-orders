/**
 * The days ahead across every plan, and changing them wherever they belong (agreed after milestone
 * 18): putting a dinner on a day, and swapping two days without choosing again.
 */
import { useMemo } from 'react';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { backend } from '@/data';
import type { ConfirmedDay } from '@/data/backend';
import { formatDay, dayName, fromISODate, recipeBook, todayIn, toISODate, upcoming, type AheadPlan, type Day, type Recipe, type UpcomingDay } from '@/domain';
import { SAVE_FAILED, useRecipes } from '@/recipes/store';
import { showToast } from '@/ui/toast';

import { useCalendar } from './calendar';
import { usePlan } from './store';

/** As far as the calendar goes. */
export const ALL_DAYS = 56;

type Cur = ReturnType<typeof useCurrent.getState>;
/** Finished plans, with the one being lived as it is on screen. */
const shoppedPlans = ({ ahead, week, weekId, weekStart }: Pick<Cur, 'ahead' | 'week' | 'weekId' | 'weekStart'>): AheadPlan[] => {
  if (!week) return ahead;
  return ahead.some((p) => p.weekId === weekId) ? ahead.map((p) => (p.weekId === weekId ? { ...p, week } : p)) : [...ahead, { weekId, weekStart, week }];
};

/** The next `count` days, today first, and the finished plans behind them. */
export function useUpcoming(count: number): { days: UpcomingDay[]; shopped: AheadPlan[]; ready: boolean } {
  const ahead = useCurrent((s) => s.ahead);
  const week = useCurrent((s) => s.week);
  const weekId = useCurrent((s) => s.weekId);
  const weekStart = useCurrent((s) => s.weekStart);
  const status = useCurrent((s) => s.status);
  const plan = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  const recipes = useRecipes((s) => s.recipes);
  const iso = toISODate(todayIn());
  return useMemo(() => {
    const shopped = shoppedPlans({ ahead, week, weekId, weekStart });
    return { shopped, days: upcoming({ today: fromISODate(iso), shopped, plan: plan ? { weekStart: planStart, days: plan.days } : null, book: recipeBook(recipes), count }), ready: status === 'ready' && !!plan };
  }, [ahead, week, weekId, weekStart, status, plan, planStart, recipes, iso, count]);
}

function dayOn(iso: string): UpcomingDay | undefined {
  const p = usePlan.getState();
  return upcoming({
    today: todayIn(),
    shopped: shoppedPlans(useCurrent.getState()),
    plan: p.week ? { weekStart: p.weekStart, days: p.week.days } : null,
    book: recipeBook(useRecipes.getState().recipes),
    count: ALL_DAYS,
  }).find((d) => d.iso === iso);
}

const confirmedDay = (d: UpcomingDay): ConfirmedDay => ({ date: d.iso, weekId: d.weekId!, index: d.index, day: d.day! });

/** Puts a dinner (or NO_MEAL, NOT_DECIDED) on a day. Its plan does the work, so shopping, stock and Undo follow. */
export async function putOn(d: Pick<UpcomingDay, 'iso'>, meal: string): Promise<boolean> {
  const day = dayOn(d.iso);
  if (!day) return false;
  if (day.source === 'shopped') {
    useCalendar.getState().openPicker(confirmedDay(day));
    await useCalendar.getState().pick(meal);
    return true;
  }
  await usePlan.getState().planDate(day.iso);
  if (usePlan.getState().pickDay === null) return false;
  usePlan.getState().pick(meal);
  return true;
}

const EMPTY: Day = { meal: null, serves: 2 };
const plain = (d: Day | null): Day => (d ? { meal: d.meal, serves: d.serves } : EMPTY);

/** Exchanges two days' dinners. Food that's been bought moves with its dinner; what's still to buy stays on the list. */
async function exchange(a: UpcomingDay, b: UpcomingDay): Promise<boolean> {
  if (a.source === 'shopped' && b.source === 'shopped') {
    // Both were shopped for: only the dates change. Each day waits for what its new dinner waited for.
    await backend().changeDay(a.weekId!, a.index, plain(b.day), { stock: [], topUp: b.waiting });
    await backend().changeDay(b.weekId!, b.index, plain(a.day), { stock: [], topUp: a.waiting });
    await Promise.all([usePlan.getState().load(true), useCurrent.getState().load(true)]);
    return true;
  }
  const s = a.source === 'shopped' ? a : b.source === 'shopped' ? b : null;
  if (!s) return usePlan.getState().placeDays([{ date: a.iso, day: plain(b.day) }, { date: b.iso, day: plain(a.day) }]);
  // One was shopped for: its food goes into stock, where the plan being made finds it.
  const p = s === a ? b : a;
  if (!(await usePlan.getState().placeDays([{ date: p.iso, day: plain(s.day) }]))) return false;
  await useCalendar.getState().put(confirmedDay(s), plain(p.day));
  return true;
}

/** Swaps two days (ISO), saying so, with Undo. A day with nothing on it just takes the dinner. */
export async function swapDates(from: string, to: string, why: 'swap' | 'clear'): Promise<void> {
  const [a, b] = [dayOn(from), dayOn(to)];
  if (!a?.day?.meal || !b || a.cooked || b.cooked) return;
  const book: Record<string, Recipe> = recipeBook(useRecipes.getState().recipes);
  const moved = !b.day?.meal;
  const refresh = () => useCalendar.getState().load(from < to ? from : to, from < to ? to : from);
  try {
    if (!(await exchange(a, b))) return;
    await refresh();
    track('days_swapped', { from: why, moved });
    const name = dayName(a.day, book);
    const undo = async () => {
      const [x, y] = [dayOn(from), dayOn(to)];
      if (x && y && (await exchange(x, y))) await refresh();
    };
    showToast(moved ? `${name} moved to ${formatDay(b.date)}` : `Swapped ${formatDay(a.date)} and ${formatDay(b.date)}`, () => void undo().catch(() => showToast(SAVE_FAILED)));
  } catch {
    showToast(SAVE_FAILED);
    await Promise.all([usePlan.getState().load(true), useCurrent.getState().load(true)]);
  }
}
