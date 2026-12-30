import { addDays, formatShort, freeStock, fromISODate, FULLDAYS, pickerOptions, recipeBook, stockItems, stockMatches, stockNames, todayIn, weekdayIndex } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { usePlan } from '@/plan/store';
import { todayIndex, useCurrent } from '@/current/store';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';

import { useCurrentView } from './useCurrentView';

/** The meal picker for a day of the current plan: "Tonight · Thursday 17 Dec", or "Friday 18 Dec". */
export function TonightPicker() {
  const day = useCurrent((s) => s.pickDay);
  const weekStart = useCurrent((s) => s.weekStart);
  const { closePicker, pick, addNewRecipe } = useCurrent();
  const v = useCurrentView();
  const plan = usePlan((s) => s.week);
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
      free
      // From your stock (agreed, milestone 13): what's at home that no planned dinner needs.
      suggested={(query) =>
        plan ? stockMatches({ recipes: v.recipes, cat: v.cat, book: recipeBook(v.recipes), pantry: freeStock(stockItems(plan.stock, plan.extra), plan.answers), days: [], day: -1, current, query }) : []
      }
      options={(query) => pickerOptions({ recipes: v.recipes, cat: v.cat, mode: 'tonight', current, query })}
      onPick={(meal) => void pick(meal)}
      onAddNew={addNewRecipe}
      onIdeas={(wish) => {
        closePicker();
        void useIdeas.getState().open({ ctx: 'cur', day: i }, name, plan ? stockNames(freeStock(stockItems(plan.stock, plan.extra), plan.answers), v.cat) : [], wish);
      }}
      onClose={closePicker}
    />
  );
}
