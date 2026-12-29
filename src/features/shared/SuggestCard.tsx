import { View } from 'react-native';

import { ChevronIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';

export type SuggestRow = {
  key: string;
  /** Small green line above: "From your stock". */
  label?: string;
  title: string;
  note?: string;
  /** A plain link row, e.g. "Explore more like this". */
  link?: boolean;
  onPress: () => void;
};

/** Suggested dinners in one group, each a row to tap (agreed, milestone 18). */
export function SuggestCard({ rows }: { rows: SuggestRow[] }) {
  return (
    <View role="list" style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
      {rows.map((r, i) => (
        <View role="listitem" key={r.key}>
          <Tap
            onPress={r.onPress}
            style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              {r.label ? <Text style={{ fontSize: 13, fontFamily: font.medium, color: colour.successText }}>{r.label}</Text> : null}
              <Text style={r.link ? { color: colour.primary, fontFamily: font.medium } : { fontFamily: font.semibold, lineHeight: 21 }}>{r.title}</Text>
              {r.note ? <Text style={{ fontSize: 13, color: colour.muted, lineHeight: 18 }}>{r.note}</Text> : null}
            </View>
            <ChevronIcon size={16} color={colour.muted} />
          </Tap>
        </View>
      ))}
    </View>
  );
}
