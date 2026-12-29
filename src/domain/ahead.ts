/** Shopping for confirmed plans that haven't started yet (agreed, milestone 16). */
import { topUpList } from './current';
import { addDays, DAYS, daysBetween, formatShort, fromISODate, toISODate, weekdayIndex, type CalDate } from './dates';
import type { ShopNeed } from './list';
import type { CurrentWeek } from './plan';
import type { Catalogue, Day, RecipeBook } from './types';

export type AheadPlan = { weekId: string; weekStart: string; week: CurrentWeek };

/**
 * What confirmed plans starting after today still need, with the days it's for ("For Tue 5 Jan").
 * `plans`: finished plans not over yet, in the order they were finished. Where they overlap the one
 * finished last wins, so a dinner it replaced needs nothing.
 */
export function aheadNeeds(plans: readonly AheadPlan[], today: CalDate, book: RecipeBook, cat: Catalogue): ShopNeed[] {
  const dateOf = (p: AheadPlan, i: number) => addDays(fromISODate(p.weekStart), i);
  const winner = new Map<string, Day>();
  for (const p of plans) p.week.days.forEach((d, i) => winner.set(toISODate(dateOf(p, i)), d));
  return plans
    .filter((p) => daysBetween(today, fromISODate(p.weekStart)) > 0)
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .flatMap((p) => {
      const days = p.week.days.map((d, i): Day => (winner.get(toISODate(dateOf(p, i)))!.meal === d.meal ? d : { meal: null, serves: d.serves }));
      const labels = days.map((_, i) => `${DAYS[weekdayIndex(dateOf(p, i))]} ${formatShort(dateOf(p, i))}`);
      // From just before its first day: every day counts, and none of them is "tonight".
      return topUpList({ days, book, cat, missed: p.week.missed, topped: p.week.topped, missedDays: p.week.missedDays, today: -0.5, labels }).map((n) => ({ ...n, weekId: p.weekId }));
    });
}
