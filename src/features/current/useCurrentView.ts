import { useMemo } from 'react';

import { addDays, aheadNeeds, DAYS, derivePlanWeek, emptyWeek, fromISODate, planNeeds, recipeBook, todayIn, toISODate, tonight, topUpList, weekdayIndex, weekProgress, type CurrentWeek, type ShopNeed } from '@/domain';
import { todayIndex, useCurrent } from '@/current/store';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

const NOTHING: CurrentWeek = { days: emptyWeek(), missed: [], topped: {} };

/** Tonight, the top-up list and the plan so far, worked out for today. No plan reads as nothing planned. */
export function useCurrentView() {
  const current = useCurrent((s) => s.week);
  const planWeek = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  // No finished plan has anything for today: tonight's dinner comes from the plan being made (milestone 17).
  const at = planStart ? todayIndex(planStart) : -1;
  const planTonight = planWeek?.days[at];
  const lived = useCurrent((s) => s.week?.days[todayIndex(s.weekStart)]);
  const fromPlan = !!planTonight?.meal && !planTonight.bought && !lived?.meal;
  const cat = useRecipes((s) => s.cat);
  const recipes = useRecipes((s) => s.recipes);
  const currentStart = useCurrent((s) => s.weekStart);
  const weekStart = fromPlan ? planStart : currentStart;
  const today = todayIndex(weekStart);
  return useMemo(() => {
    const book = recipeBook(recipes);
    // What tonight's dinner still needs is missing, whichever plan it's in.
    const home = fromPlan ? derivePlanWeek(planWeek!, { cat, recipes, regulars: [] }).pantry : {};
    const week: CurrentWeek = fromPlan
      ? { days: planWeek!.days, missed: planNeeds({ days: planWeek!.days, book, pantry: home, ticked: planWeek!.ticked })[today] ?? [], topped: {} }
      : (current ?? NOTHING);
    // The top-up list is the plan you're in's; the plan being made has its own list.
    const cur = current ?? NOTHING;
    const day = todayIndex(currentStart);
    const curLabels = currentStart ? cur.days.map((_, i) => DAYS[weekdayIndex(addDays(fromISODate(currentStart), i))]!) : undefined;
    const labels = weekStart ? week.days.map((_, i) => DAYS[weekdayIndex(addDays(fromISODate(weekStart), i))]!) : undefined;
    const input = { days: week.days, book, cat, missed: week.missed, topped: week.topped, missedDays: week.missedDays, today, labels };
    return { today, weekStart, fromPlan, week, cat, recipes, tonight: tonight(input), topUp: topUpList({ days: cur.days, book, cat, missed: cur.missed, topped: cur.topped, missedDays: cur.missedDays, today: day, labels: curLabels }), progress: weekProgress(cur.days, book, day, cur.cooked) };
  }, [current, currentStart, fromPlan, planWeek, weekStart, cat, recipes, today]);
}

export type CurrentView = ReturnType<typeof useCurrentView>;

/** What confirmed dinners still need, for the Shop tab: this week's, then plans that start later (milestone 16). */
export function useShopNeeds(): { needs: ShopNeed[]; ahead: boolean } {
  const { topUp, cat, recipes } = useCurrentView();
  const weekId = useCurrent((s) => s.weekId);
  const plans = useCurrent((s) => s.ahead);
  const day = toISODate(todayIn());
  return useMemo(() => {
    const later = aheadNeeds(plans, fromISODate(day), recipeBook(recipes), cat);
    return { needs: [...topUp.map((n) => ({ ...n, weekId })), ...later], ahead: later.length > 0 };
  }, [topUp, weekId, plans, day, recipes, cat]);
}
