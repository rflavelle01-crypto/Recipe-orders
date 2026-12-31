import { View } from 'react-native';

import { dinnerOf, formatShort, FULLDAYS, MAX_SERVES, MIN_SERVES, pickerOptions, plural, spareNames, stockMatches, toISODate, weekdayIndex } from '@/domain';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { useHouseFood, useSuggestInput } from '@/features/shared/useSuggestions';
import { useIdeas } from '@/ideas/store';
import { useUpcoming, ALL_DAYS } from '@/plan/days';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';

import { PersonIcon } from '@/ui/icons';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

/** Choosing a dinner for a day of the plan being made. */
export function MealPicker({ p }: { p: PlanView }) {
  const day = usePlan((s) => s.pickDay);
  const { closePicker, pick, serves, addNewRecipe } = usePlan();
  const input = useSuggestInput();
  const pantry = useHouseFood();
  const date = day === null ? null : p.dates[day];
  const visible = !!date;
  const current = visible ? (p.week.days[day!]!.meal ?? null) : null;
  const name = date ? FULLDAYS[weekdayIndex(date)]! : '';
  const { days } = useUpcoming(ALL_DAYS);
  const at = date ? days.find((d) => d.iso === toISODate(date)) : undefined;

  const chosen = visible ? p.week.days[day!]! : null;
  const people = chosen && dinnerOf(chosen, p.view.book) ? (
    <View style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 6, paddingLeft: 14, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ flex: 1, fontFamily: font.semibold }}>{p.view.book[current!]!.name}</Text>
      <Stepper
        value={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 30, justifyContent: 'center' }}>
            <PersonIcon color={colour.ink} />
            <Text style={{ fontSize: 15, fontFamily: font.semibold }}>{chosen.serves}</Text>
          </View>
        }
        label={`Cooking for ${plural(chosen.serves, 'person', 'people')} on ${name} ${formatShort(date!)}`}
        lessLabel="One fewer person"
        moreLabel="One more person"
        onLess={() => serves(day!, -1)}
        onMore={() => serves(day!, 1)}
        lessDisabled={chosen.serves <= MIN_SERVES}
        moreDisabled={chosen.serves >= MAX_SERVES}
      />
    </View>
  ) : undefined;

  return (
    <MealPickerSheet
      people={people}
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
        const have = input ? spareNames(input) : [];
        if (wish) void useIdeas.getState().open({ ctx: 'plan', day: day ?? 0 }, name, have, wish);
        else useIdeas.getState().ask({ ctx: 'plan', day: day ?? 0 }, name, have);
      }}
      onClose={closePicker}
    />
  );
}
