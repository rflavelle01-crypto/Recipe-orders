import { addDays, formatShort, fromISODate, FULLDAYS, pickerOptions, todayIn, weekdayIndex } from '@/domain';
import { todayIndex, useCurrent } from '@/current/store';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';

import { useCurrentView } from './useCurrentView';

/** The meal picker for a day of the current plan: "Tonight · Thursday 17 Dec", or "Friday 18 Dec". */
export function TonightPicker() {
  const day = useCurrent((s) => s.pickDay);
  const weekStart = useCurrent((s) => s.weekStart);
  const { closePicker, pick, addNewRecipe } = useCurrent();
  const v = useCurrentView();
  const visible = day !== null;
  const i = day ?? v.today;
  const current = v.week.days[i]?.meal ?? null;
  const date = weekStart ? addDays(fromISODate(weekStart), i) : todayIn();
  const name = FULLDAYS[weekdayIndex(date)]!;
  const title = i === todayIndex() ? `Tonight · ${name} ${formatShort(date)}` : `${name} ${formatShort(date)}`;

  return (
    <MealPickerSheet
      visible={visible}
      title={title}
      dayName={name}
      current={current}
      options={(query) => pickerOptions({ recipes: v.recipes, cat: v.cat, mode: 'tonight', current, query })}
      onPick={(meal) => void pick(meal)}
      onAddNew={addNewRecipe}
      onClose={closePicker}
    />
  );
}
