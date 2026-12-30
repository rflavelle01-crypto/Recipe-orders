import { useMemo } from 'react';

import { useCurrentView } from '@/features/current/useCurrentView';
import { addDays, fromISODate, houseFood, recipeBook, stockItems, todayIn, toISODate, type CalDate, type Day, type Pantry, type SuggestInput } from '@/domain';
import { useCurrent } from '@/current/store';
import { usePlan } from '@/plan/store';

/** What the dinner suggestions are worked out from: stock, recipes and every dinner still to come. */
export function useSuggestInput(): SuggestInput | null {
  const plan = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  const ahead = useCurrent((s) => s.ahead);
  const { week, today, cat, recipes } = useCurrentView();
  const iso = toISODate(todayIn());
  return useMemo(() => {
    if (!plan) return null;
    const now = fromISODate(iso);
    const dinners: { iso: string; meal: string }[] = [];
    const add = (from: CalDate, days: readonly Day[]) =>
      days.forEach((d, i) => {
        const on = toISODate(addDays(from, i));
        if (d.meal && on >= iso) dinners.push({ iso: on, meal: d.meal });
      });
    add(addDays(now, -today), week.days);
    for (const p of ahead) add(fromISODate(p.weekStart), p.week.days);
    if (planStart) add(fromISODate(planStart), plan.days);
    return { today: now, items: stockItems(plan.stock, plan.extra), answers: plan.answers, recipes, book: recipeBook(recipes), cat, days: plan.days, dinners };
  }, [plan, planStart, ahead, week, today, cat, recipes, iso]);
}

/** Everything at home, for the dinner pickers' "From your stock". */
export function useHouseFood(): Pantry {
  const input = useSuggestInput();
  return useMemo(() => (input ? houseFood(input) : {}), [input]);
}
