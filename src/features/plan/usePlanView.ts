import { useMemo } from 'react';

import { derivePlanWeek, planDates, type CalDate } from '@/domain';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

export function fromISO(iso: string): CalDate {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** The plan worked out (list, counts, action) plus its dates. */
export function usePlanView() {
  const week = usePlan((s) => s.week);
  const weekStart = usePlan((s) => s.weekStart);
  const regulars = usePlan((s) => s.regulars);
  const cat = useRecipes((s) => s.cat);
  const recipes = useRecipes((s) => s.recipes);
  return useMemo(() => {
    if (!week || !weekStart) return null;
    const start = fromISO(weekStart);
    return {
      week,
      cat,
      recipes,
      regulars,
      dates: planDates(start, week.days.length),
      view: derivePlanWeek(week, { cat, recipes, regulars }),
    };
  }, [week, weekStart, regulars, cat, recipes]);
}

export type PlanView = NonNullable<ReturnType<typeof usePlanView>>;
