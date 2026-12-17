import { useMemo } from 'react';

import { emptyWeek, recipeBook, tonight, topUpList, weekProgress, type CurrentWeek } from '@/domain';
import { todayIndex, useCurrent } from '@/current/store';
import { useRecipes } from '@/recipes/store';

const NOTHING: CurrentWeek = { days: emptyWeek(), missed: [], topped: {} };

/** Tonight, the top-up list and the week so far, worked out for today. No week reads as nothing planned. */
export function useCurrentView() {
  const week = useCurrent((s) => s.week) ?? NOTHING;
  const cat = useRecipes((s) => s.cat);
  const recipes = useRecipes((s) => s.recipes);
  const today = todayIndex();
  return useMemo(() => {
    const book = recipeBook(recipes);
    const input = { days: week.days, book, cat, missed: week.missed, topped: week.topped, today };
    return { today, week, cat, recipes, tonight: tonight(input), topUp: topUpList(input), progress: weekProgress(week.days, book, today) };
  }, [week, cat, recipes, today]);
}

export type CurrentView = ReturnType<typeof useCurrentView>;
