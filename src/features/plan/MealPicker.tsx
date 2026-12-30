import { formatShort, FULLDAYS, pickerOptions, spareNames, stockMatches, toISODate, weekdayIndex } from '@/domain';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { useHouseFood, useSuggestInput } from '@/features/shared/useSuggestions';
import { useIdeas } from '@/ideas/store';
import { useUpcoming, ALL_DAYS } from '@/plan/days';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';

import type { PlanView } from './usePlanView';

/** Choosing a dinner for a day of the plan being made. */
export function MealPicker({ p }: { p: PlanView }) {
  const day = usePlan((s) => s.pickDay);
  const { closePicker, pick, addNewRecipe } = usePlan();
  const input = useSuggestInput();
  const pantry = useHouseFood();
  const date = day === null ? null : p.dates[day];
  const visible = !!date;
  const current = visible ? (p.week.days[day!]!.meal ?? null) : null;
  const name = date ? FULLDAYS[weekdayIndex(date)]! : '';
  const { days } = useUpcoming(ALL_DAYS);
  const at = date ? days.find((d) => d.iso === toISODate(date)) : undefined;

  return (
    <MealPickerSheet
      visible={visible}
      title={date ? `${name} ${formatShort(date)}` : ''}
      dayName={name}
      current={current}
      suggested={(query) => stockMatches({ recipes: p.recipes, cat: p.cat, book: p.view.book, pantry, days: p.week.days, day: day ?? 0, current, query })}
      options={(query) => pickerOptions({ recipes: p.recipes, cat: p.cat, mode: 'plan', current, query, unused: new Set(p.view.unused) })}
      onSwap={() => {
        closePicker();
        if (at) useMove.getState().swap(at);
      }}
      onPick={(meal) => (useMove.getState().warn(at, meal) ? closePicker() : pick(meal))}
      onAddNew={addNewRecipe}
      // Dinner ideas online (agreed, milestone 14), using what's at home that no dinner needs.
      onIdeas={(wish) => {
        closePicker();
        void useIdeas.getState().open({ ctx: 'plan', day: day ?? 0 }, name, input ? spareNames(input) : [], wish);
      }}
      onClose={closePicker}
    />
  );
}
