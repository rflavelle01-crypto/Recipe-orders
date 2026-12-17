import { useState } from 'react';
import { View } from 'react-native';

import { formatShort, FULLDAYS, NO_MEAL, noRecipeMatchPicker, offerNoMeal, pickerOptions } from '@/domain';
import { usePlan } from '@/plan/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { BagIcon } from '@/ui/icons';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

const BAG = '#6B4A06';
const tone = { muted: { color: colour.muted }, good: { color: colour.successText, fontFamily: font.semibold }, warn: { color: colour.error } };

/** Choosing a dinner for a day of the plan week, or swapping one from a gap card. */
export function MealPicker({ p }: { p: PlanView }) {
  const day = usePlan((s) => s.pickDay);
  const fixMode = usePlan((s) => s.pickFix);
  const { closePicker, pick, addNewRecipe } = usePlan();
  const [query, setQuery] = useState('');
  const visible = day !== null;
  const current = visible ? (p.week.days[day]!.meal ?? null) : null;
  const options = visible ? pickerOptions({ recipes: p.recipes, cat: p.cat, mode: fixMode ? 'fix' : 'plan', current, query, got: p.view.got, unused: new Set(p.view.unused) }) : [];
  const title = visible ? `${FULLDAYS[day]} ${formatShort(p.dates[day]!)}` : '';
  const done = (fn: () => void) => () => {
    setQuery('');
    fn();
  };

  return (
    <BottomSheet visible={visible} title={title} onClose={done(closePicker)}>
      <View style={{ gap: 10 }}>
        {fixMode ? <Text style={{ fontSize: 14, color: colour.muted }}>{"Meals that need nothing you're missing are listed first."}</Text> : null}
        <SearchField value={query} onChange={setQuery} label="Search your recipes" placeholder="Search your recipes" />
        {offerNoMeal(current, query) ? (
          <Tap
            onPress={done(() => pick(NO_MEAL))}
            style={{ minHeight: 56, backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <BagIcon color={BAG} />
            <Text style={{ flex: 1, fontFamily: font.semibold }}>No meal needed</Text>
            <Text style={{ fontSize: 12, color: BAG }}>eating out, away…</Text>
          </Tap>
        ) : null}
        {options.map((o) => (
          <Tap
            key={o.id}
            onPress={done(() => pick(o.id))}
            style={{ minHeight: 56, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontFamily: font.semibold }}>{o.name}</Text>
              <Text style={[{ fontSize: 12 }, tone[o.tone]]}>{o.note}</Text>
            </View>
            <Text style={{ fontSize: 13, color: colour.muted }}>{o.time}</Text>
          </Tap>
        ))}
        {query.trim() && !options.length ? <Text style={{ fontSize: 14, color: colour.muted, paddingVertical: 4, paddingHorizontal: 2 }}>{noRecipeMatchPicker(query)}</Text> : null}
        <Tap
          onPress={done(addNewRecipe)}
          style={{ minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colour.primary, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>{`+ Add a new recipe for ${visible ? FULLDAYS[day] : ''}`}</Text>
        </Tap>
      </View>
    </BottomSheet>
  );
}
