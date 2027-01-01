import { useEffect } from 'react';
import { View } from 'react-native';

import type { Feature } from '@/data/backend';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { useSoon } from './store';

/** Something that's coming soon, with a button to ask for it. */
export function ComingSoon({ feature, title }: { feature: Feature; title: string }) {
  const { asked, sending, failed, load, ask } = useSoon();
  useEffect(() => void load(), [load]);
  const done = asked.includes(feature);
  const wrong = failed === feature;
  return (
    <View style={{ borderTopWidth: 1, borderColor: colour.border, marginTop: 4, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: font.semibold }}>{title}</Text>
        <Text role="status" style={{ fontSize: 13, color: wrong ? colour.error : colour.muted, lineHeight: 18 }}>{done ? 'Coming soon. You’ve asked for this.' : wrong ? 'That didn’t send. Try again.' : 'Coming soon'}</Text>
      </View>
      {done ? null : (
        <Tap accessibilityLabel={`Request ${title.charAt(0).toLowerCase()}${title.slice(1)}`} disabled={!!sending} onPress={() => void ask(feature)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.outline }}>
          <Text style={{ fontFamily: font.semibold }}>Request</Text>
        </Tap>
      )}
    </View>
  );
}
