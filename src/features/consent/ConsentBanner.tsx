import { View } from 'react-native';

import { needsConsent, useConsent } from '@/analytics/consent';
import { DEMO } from '@/data/mode';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/**
 * Web only: analytics start after the user allows them. Not in the prototype:
 * copy to be agreed.
 */
export function ConsentBanner() {
  const { consent, loaded, set } = useConsent();
  // Preview mode sends no analytics, so there's nothing to ask.
  if (DEMO || !needsConsent || !loaded || consent !== 'unknown') return null;
  return (
    <View
      role="region"
      aria-label="Analytics"
      style={{ position: 'absolute', left: 16, right: 16, top: 16, zIndex: 20, maxWidth: 568, alignSelf: 'center', backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, padding: 14, gap: 10, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}
    >
      <Text style={{ fontFamily: font.semibold }}>Help us improve the app?</Text>
      <Text style={{ color: colour.muted, fontSize: 14, lineHeight: 20 }}>
        We’d like to count which features get used. We never send recipes, names or links.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tap onPress={() => set('denied')} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1.5, borderColor: colour.outline, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.semibold }}>No thanks</Text>
        </Tap>
        <Tap onPress={() => set('granted')} style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: colour.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.semibold, color: colour.surface }}>Allow</Text>
        </Tap>
      </View>
    </View>
  );
}
