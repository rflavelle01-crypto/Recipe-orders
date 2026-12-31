import { addDays, formatShort, fromISODate, FULLDAYS, pickerOptions, recipeBook, spareNames, stockMatches, todayIn, toISODate, weekdayIndex } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { ALL_DAYS, useUpcoming } from '@/plan/days';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';
import { todayIndex, useCurrent } from '@/current/store';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { useHouseFood, useSuggestInput } from '@/features/shared/useSuggestions';

import { useCurrentView } from './useCurrentView';

/** The meal picker for a day of the current plan: "Tonight · Thursday 17 Dec", or "Friday 18 Dec". */
export function TonightPicker() {
  const day = useCurrent((s) => s.pickDay);
  const weekStart = useCurrent((s) => s.weekStart);
  const { closePicker, pick, addNewRecipe } = useCurrent();
  const v = useCurrentView();
  const plan = usePlan((s) => s.week);
  const input = useSuggestInput();
  const pantry = useHouseFood();
  const visible = day !== null;
  const i = day ?? v.today;
  const current = v.week.days[i]?.meal ?? null;
  const date = weekStart ? addDays(fromISODate(weekStart), i) : todayIn();
  const { days } = useUpcoming(ALL_DAYS);
  const at = days.find((d) => d.iso === toISODate(date));
  const name = FULLDAYS[weekdayIndex(date)]!;
  const title = i === todayIndex() ? `Tonight · ${name} ${formatShort(date)}` : `${name} ${formatShort(date)}`;

  return (
    <MealPickerSheet
      visible={visible}
      title={title}
      dayName={name}
      current={current}
      // From your stock (agreed, milestone 13): what's at home that no planned dinner needs.
      suggested={(query) => (plan ? stockMatches({ recipes: v.recipes, cat: v.cat, book: recipeBook(v.recipes), pantry, days: plan.days, day: -1, current, query }) : [])}
      options={(query) => pickerOptions({ recipes: v.recipes, cat: v.cat, mode: 'tonight', current, query })}
      onSwap={() => {
        closePicker();
        if (at) useMove.getState().swap(at);
      }}
      onPick={(meal) => (useMove.getState().warn(at, meal) ? closePicker() : void pick(meal))}
      onAddNew={addNewRecipe}
      onIdeas={(wish) => {
        closePicker();
        const have = input ? spareNames(input) : [];
        if (wish) void useIdeas.getState().open({ ctx: 'cur', day: i }, name, have, wish);
        else useIdeas.getState().ask({ ctx: 'cur', day: i }, name, have);
      }}
      onClose={closePicker}
    />
  );
}
