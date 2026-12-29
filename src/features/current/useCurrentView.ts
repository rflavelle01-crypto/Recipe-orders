import { useMemo } from 'react';

import { addDays, aheadNeeds, DAYS, emptyWeek, fromISODate, recipeBook, todayIn, toISODate, tonight, topUpList, weekdayIndex, weekProgress, type CurrentWeek, type ShopNeed } from '@/domain';
import { todayIndex, useCurrent } from '@/current/store';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

const NOTHING: CurrentWeek = { days: emptyWeek(), missed: [], topped: {} };

/** Tonight, the top-up list and the plan so far, worked out for today. No plan reads as nothing planned. */
export function useCurrentView() {
  const current = useCurrent((s) => s.week);
  const planWeek = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  // No finished plan covers today: tonight's dinner comes from the plan being made (milestone 17).
  const at = planStart ? todayIndex(planStart) : -1;
  const fromPlan = !current && !!planWeek?.days[at]?.meal;
  const cat = useRecipes((s) => s.cat);
  const recipes = useRecipes((s) => s.recipes);
  const currentStart = useCurrent((s) => s.weekStart);
  const weekStart = fromPlan ? planStart : currentStart;
  const today = todayIndex(weekStart);
  return useMemo(() => {
    const week: CurrentWeek = current ?? (fromPlan ? { days: planWeek!.days, missed: [], topped: {} } : NOTHING);
    const book = recipeBook(recipes);
    const labels = weekStart ? week.days.map((_, i) => DAYS[weekdayIndex(addDays(fromISODate(weekStart), i))]!) : undefined;
    const input = { days: week.days, book, cat, missed: week.missed, topped: week.topped, missedDays: week.missedDays, today, labels };
    return { today, weekStart, fromPlan, week, cat, recipes, tonight: tonight(input), topUp: topUpList(input), progress: weekProgress(fromPlan ? NOTHING.days : week.days, book, today, week.cooked) };
  }, [current, fromPlan, planWeek, weekStart, cat, recipes, today]);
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
