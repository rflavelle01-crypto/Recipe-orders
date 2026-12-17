import { useMemo } from 'react';

import { addDays, derivePlanWeek, type CalDate } from '@/domain';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';

export function fromISO(iso: string): CalDate {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** The plan week worked out (list, counts, action) plus its seven dates. */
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
      dates: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
      view: derivePlanWeek(week, { cat, recipes, regulars }),
    };
  }, [week, weekStart, regulars, cat, recipes]);
}

export type PlanView = NonNullable<ReturnType<typeof usePlanView>>;
