import { addDays, formatShort, FULLDAYS, pickerOptions, todayIn } from '@/domain';
import { useCurrent } from '@/current/store';
import { fromISO } from '@/features/plan/usePlanView';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';

import { useCurrentView } from './useCurrentView';

/** The meal picker for tonight, in the current week: "Tonight · Thursday 17 Dec". */
export function TonightPicker() {
  const visible = useCurrent((s) => s.picking);
  const monday = useCurrent((s) => s.monday);
  const { closePicker, pick, addNewRecipe } = useCurrent();
  const v = useCurrentView();
  const current = v.week.days[v.today]?.meal ?? null;
  const date = monday ? addDays(fromISO(monday), v.today) : todayIn();
  const title = `Tonight · ${FULLDAYS[v.today]} ${formatShort(date)}`;

  return (
    <MealPickerSheet
      visible={visible}
      title={title}
      dayName={FULLDAYS[v.today]!}
      current={current}
      options={(query) => pickerOptions({ recipes: v.recipes, cat: v.cat, mode: 'tonight', current, query })}
      onPick={(meal) => void pick(meal)}
      onAddNew={addNewRecipe}
      onClose={closePicker}
    />
  );
}
