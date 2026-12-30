import { useEffect } from 'react';
import { View } from 'react-native';

import { boughtFood, dayName, formatDay, listJoin, NO_MEAL, recipeBook, sameFood, spareFood, toISODate, todayIn } from '@/domain';
import { useUpcoming } from '@/plan/days';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { ChevronIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';

import { useSuggestInput } from './useSuggestions';

/** How far ahead a dinner can be moved or swapped. */
const CHOICES = 14;

function Row({ first, title, note, onPress }: { first: boolean; title: string; note: string; onPress: () => void }) {
  return (
    <View role="listitem">
      <Tap onPress={onPress} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: first ? 0 : 1, borderTopColor: colour.divider }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ fontFamily: font.semibold, lineHeight: 21 }}>{title}</Text>
          <Text style={{ fontSize: 13, color: colour.muted, lineHeight: 18 }}>{note}</Text>
        </View>
        <ChevronIcon size={16} color={colour.muted} />
      </Tap>
    </View>
  );
}

const listStyle = { backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' } as const;

/**
 * Before clearing a day that's been shopped for: what was bought, and what else could be done with it.
 * Its list of days also swaps two days, from the dinner picker.
 */
export function MoveSheet() {
  const open = useMove((s) => s.open);
  const { close, clear, other, to, view } = useMove();
  const input = useSuggestInput();
  const { days } = useUpcoming(CHOICES);
  // Opened from Tonight, the plan being made may not be loaded yet.
  useEffect(() => {
    if (open) void usePlan.getState().load();
  }, [open]);
  if (!open || !input) return <BottomSheet visible={false} title="" onClose={close}>{null}</BottomSheet>;

  const { day, choice } = open;
  const book = recipeBook(input.recipes);
  const dinner = day.day ? dayName(day.day, book) : '';
  const food = boughtFood(day, book);
  const back = choice ? <SheetButton kind="outline" label="Back" onPress={() => view('bought')} /> : null;

  if (open.view === 'days') {
    const today = toISODate(todayIn());
    const others = days.filter((d) => d.iso !== day.iso && !d.cooked);
    return (
      <BottomSheet visible title={choice ? `Move ${dinner}` : `Swap ${formatDay(day.date)}`} onClose={close}>
        <View style={{ gap: 12 }}>
          <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>A day with a dinner swaps with this one.</Text>
          <View role="list" aria-label="Days" style={listStyle}>
            {others.map((d, i) => (
              <Row
                key={d.iso}
                first={i === 0}
                title={d.iso === today ? 'Tonight' : formatDay(d.date)}
                note={!d.day?.meal ? 'Nothing planned' : d.day.meal === NO_MEAL ? 'No meal needed' : `Swap with ${dayName(d.day, book)}`}
                onPress={() => void to(d.iso)}
              />
            ))}
          </View>
          {back}
        </View>
      </BottomSheet>
    );
  }

  const options = sameFood({ food, left: spareFood(input), book, cat: input.cat, not: new Set((input.dinners ?? []).map((d) => d.meal)) });
  if (open.view === 'dinners') {
    return (
      <BottomSheet visible title="Use the same food" onClose={close}>
        <View style={{ gap: 12 }}>
          <View role="list" aria-label="Dinners to choose from" style={listStyle}>
            {options.map((o, i) => (
              <Row key={o.id} first={i === 0} title={o.name} note={o.note} onPress={() => void other(o.id)} />
            ))}
          </View>
          {back}
        </View>
      </BottomSheet>
    );
  }

  const names = Object.keys(food).map((k) => (input.cat[k]?.label ?? k).toLowerCase());
  return (
    <BottomSheet visible title="You’ve already bought food for this" onClose={close}>
      <View style={{ gap: 12 }}>
        <Text style={{ fontSize: 15, lineHeight: 21 }}>{`${dinner}, ${formatDay(day.date)}: ${names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : listJoin(names)}.`}</Text>
        <View role="list" aria-label="What to do" style={listStyle}>
          <Row first title="Move it to another day" note="The food goes with it" onPress={() => view('days')} />
          {options.length ? <Row first={false} title="Choose a different dinner" note="One that uses the same food" onPress={() => view('dinners')} /> : null}
          <Row first={false} title={choice === NO_MEAL ? 'No meal needed' : 'Clear the day'} note="The food stays in Stock" onPress={() => void clear()} />
        </View>
      </View>
    </BottomSheet>
  );
}
