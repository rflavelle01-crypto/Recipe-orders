import { formatShort, FULLDAYS, pickerOptions, stockMatches, weekdayIndex } from '@/domain';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { usePlan } from '@/plan/store';

import type { PlanView } from './usePlanView';

/** Choosing a dinner for a day of the plan week, or swapping one from a gap card. */
export function MealPicker({ p }: { p: PlanView }) {
  const day = usePlan((s) => s.pickDay);
  const fixMode = usePlan((s) => s.pickFix);
  const { closePicker, pick, addNewRecipe } = usePlan();
  const visible = day !== null;
  const current = visible ? (p.week.days[day]!.meal ?? null) : null;

  return (
    <MealPickerSheet
      visible={visible}
      title={visible ? `${FULLDAYS[weekdayIndex(p.dates[day]!)]} ${formatShort(p.dates[day]!)}` : ''}
      dayName={visible ? FULLDAYS[weekdayIndex(p.dates[day]!)]! : ''}
      current={current}
      note={fixMode ? "Meals that need nothing you're missing are listed first." : undefined}
      suggested={fixMode ? undefined : (query) => stockMatches({ recipes: p.recipes, cat: p.cat, book: p.view.book, pantry: p.view.pantry, days: p.week.days, day: day ?? 0, current, query })}
      options={(query) => pickerOptions({ recipes: p.recipes, cat: p.cat, mode: fixMode ? 'fix' : 'plan', current, query, got: p.view.got, unused: new Set(p.view.unused) })}
      onPick={pick}
      onAddNew={addNewRecipe}
      onClose={closePicker}
    />
  );
}
