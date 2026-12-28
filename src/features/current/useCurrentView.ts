import { useMemo } from 'react';

import { addDays, DAYS, emptyWeek, fromISODate, recipeBook, tonight, topUpList, weekdayIndex, weekProgress, type CurrentWeek } from '@/domain';
import { todayIndex, useCurrent } from '@/current/store';
import { useRecipes } from '@/recipes/store';

const NOTHING: CurrentWeek = { days: emptyWeek(), missed: [], topped: {} };

/** Tonight, the top-up list and the plan so far, worked out for today. No plan reads as nothing planned. */
export function useCurrentView() {
  const week = useCurrent((s) => s.week) ?? NOTHING;
  const cat = useRecipes((s) => s.cat);
  const recipes = useRecipes((s) => s.recipes);
  const weekStart = useCurrent((s) => s.weekStart);
  const today = todayIndex(weekStart);
  return useMemo(() => {
    const book = recipeBook(recipes);
    const labels = weekStart ? week.days.map((_, i) => DAYS[weekdayIndex(addDays(fromISODate(weekStart), i))]!) : undefined;
    const input = { days: week.days, book, cat, missed: week.missed, topped: week.topped, today, labels };
    return { today, weekStart, week, cat, recipes, tonight: tonight(input), topUp: topUpList(input), progress: weekProgress(week.days, book, today, week.cooked) };
  }, [week, weekStart, cat, recipes, today]);
}

export type CurrentView = ReturnType<typeof useCurrentView>;
