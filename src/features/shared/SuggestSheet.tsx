import { View } from 'react-native';

import { dayName, daysBetween, formatDay, fromISODate, listJoin, NO_MEAL, PLAN_AHEAD_DAYS, recipeFit, spareFood, todayIn, toISODate } from '@/domain';
import { useUpcoming } from '@/plan/days';
import { usePlan } from '@/plan/store';
import { useSuggest } from '@/suggest/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { ChevronIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';

import { useSuggestInput } from './useSuggestions';

/** A suggested dinner (agreed, milestone 18): what's at home for it, what to buy, and which day to have it. */
export function SuggestSheet() {
  const open = useSuggest((s) => s.open);
  const { close, choose } = useSuggest();
  const input = useSuggestInput();
  const planStart = usePlan((s) => s.weekStart);
  // Up to a use-by date; otherwise the next seven days and the rest of the plan being made.
  const today = todayIn();
  const planEnd = planStart && input ? daysBetween(today, fromISODate(planStart)) + input.days.length : 0;
  const count = Math.min(14, open?.until ? Math.max(1, daysBetween(today, fromISODate(open.until)) + 1) : Math.max(PLAN_AHEAD_DAYS, planEnd));
  // Tonight isn't offered once it's cooked.
  const days = useUpcoming(count).days.filter((d) => !d.cooked);

  const recipe = open && input ? input.book[open.recipeId] : undefined;
  if (!open || !input || !recipe) return <BottomSheet visible={false} title="" onClose={close}>{null}</BottomSheet>;

  const { have, missing } = recipeFit(recipe, spareFood(input), input.cat);
  const names = (keys: string[]) => listJoin(keys.map((k) => (input.cat[k]?.label ?? k).toLowerCase()));
  return (
    <BottomSheet visible title={recipe.name} onClose={close}>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 15, color: colour.muted }}>{[recipe.time, `makes ${recipe.base}`].filter(Boolean).join(' · ')}</Text>
          {have.length ? <Text style={{ fontSize: 15, lineHeight: 21 }}>{`At home: ${names(have)}`}</Text> : null}
          <Text style={{ fontSize: 15, lineHeight: 21 }}>{missing.length ? `To buy: ${names(missing)}` : 'Nothing to buy'}</Text>
        </View>
        <Eyebrow size={13} role="heading" aria-level={3}>
          Which day?
        </Eyebrow>
        <View role="list" style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
          {days.map((c, i) => {
            const when = i === 0 && c.iso === toISODate(input.today) ? 'Tonight' : formatDay(c.date);
            const now = c.day?.meal === NO_MEAL ? 'No meal needed' : c.day?.meal ? `Instead of ${dayName(c.day, input.book)}` : 'Nothing planned';
            return (
              <View role="listitem" key={c.iso}>
                <Tap
                  onPress={() => void choose(c)}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}
                >
                  <Text numberOfLines={1} style={{ width: 100, fontFamily: font.semibold }}>{when}</Text>
                  <Text style={{ flex: 1, minWidth: 0, fontSize: 14, color: colour.muted, lineHeight: 19 }}>{now}</Text>
                  <ChevronIcon size={16} color={colour.muted} />
                </Tap>
              </View>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}
