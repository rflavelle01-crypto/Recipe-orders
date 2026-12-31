import { View } from 'react-native';

import { addDays, formatDay, fromISODate, todayIn, toISODate } from '@/domain';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/** "Today", "Tomorrow" or "Thu 31 Dec". */
export function dateLabel(iso: string): string {
  const today = todayIn();
  return iso === toISODate(today) ? 'Today' : iso === toISODate(addDays(today, 1)) ? 'Tomorrow' : formatDay(fromISODate(iso));
}

/** A use-by date: none, the next seven days, or one already set outside them. */
export function DateChips({ label, value, onPick }: { label: string; value: string | null; onPick: (iso: string | null) => void }) {
  const today = todayIn();
  const dates = Array.from({ length: 7 }, (_, i) => toISODate(addDays(today, i)));
  if (value && !dates.includes(value)) dates.push(value);
  return (
    <View role="group" aria-label={`${label}: use by`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {[null, ...dates].map((iso) => {
        const on = iso === value;
        return (
          <Tap
            key={iso ?? 'none'}
            pressed={on}
            onPress={() => onPick(iso)}
            style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? colour.primary : colour.surface }}
          >
            <Text style={{ fontSize: 14, fontFamily: font.medium, color: on ? colour.surface : colour.ink }}>{iso ? dateLabel(iso) : 'No date'}</Text>
          </Tap>
        );
      })}
    </View>
  );
}
