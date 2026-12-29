import { useEffect } from 'react';
import { View } from 'react-native';

import { useCurrent } from '@/current/store';
import { addDays, dayChoices, dayName, formatDay, freeStock, listJoin, NO_MEAL, recipeFit, stockLeft, todayIn, toISODate } from '@/domain';
import { useCalendar } from '@/plan/calendar';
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
  const confirmed = useCalendar((s) => s.days);
  const planStart = usePlan((s) => s.weekStart);
  const current = useCurrent((s) => s.week);
  const currentStart = useCurrent((s) => s.weekStart);
  const showing = !!open;
  useEffect(() => {
    const t = todayIn();
    if (showing) void useCalendar.getState().load(toISODate(t), toISODate(addDays(t, 13)));
  }, [showing]);

  const recipe = open && input ? input.book[open.recipeId] : undefined;
  if (!open || !input || !recipe) return <BottomSheet visible={false} title="" onClose={close}>{null}</BottomSheet>;

  const { have, missing } = recipeFit(recipe, stockLeft(freeStock(input.items, input.answers), input.days, input.book), input.cat);
  const names = (keys: string[]) => listJoin(keys.map((k) => (input.cat[k]?.label ?? k).toLowerCase()));
  const days = dayChoices({
    today: input.today,
    current: current && currentStart ? { weekStart: currentStart, days: current.days, cooked: current.cooked } : null,
    confirmed,
    plan: planStart ? { weekStart: planStart, days: input.days } : null,
    until: open.until,
  });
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
