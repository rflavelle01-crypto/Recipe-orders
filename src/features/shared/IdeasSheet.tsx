import { ActivityIndicator, View } from 'react-native';

import { listJoin } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

export const IDEAS_SEARCHING = 'Looking on recipe sites for dinners that use what you have. This can take up to a minute.';

/** Dinner ideas online (agreed, milestone 14): the ideas found, for one day. */
export function IdeasSheet() {
  const { visible, status, ideas, error, dayName, have, wish, retry, choose, close } = useIdeas();
  const forWhat = wish ? `“${wish}”` : have.length ? `using ${listJoin(have.slice(0, 4).map((h) => h.toLowerCase()))}${have.length > 4 ? ' and more' : ''}` : '';
  return (
    <BottomSheet visible={visible} title={`Ideas for ${dayName}`} onClose={close}>
      <View style={{ gap: 10 }}>
        {forWhat ? <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{`Dinners ${forWhat}.`}</Text> : null}
        {status === 'searching' ? (
          <View role="status" style={{ gap: 12, alignItems: 'center', paddingVertical: 18 }}>
            <ActivityIndicator accessibilityLabel="Looking for ideas" color={colour.primary} />
            <Text style={{ fontSize: 14, color: colour.muted, textAlign: 'center', lineHeight: 20 }}>{IDEAS_SEARCHING}</Text>
          </View>
        ) : status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Text role="alert" style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{error}</Text>
            <SheetButton kind="outline" label="Try again" onPress={() => void retry()} />
          </View>
        ) : (
          <>
            <Eyebrow size={12} role="heading" aria-level={3}>
              From the web
            </Eyebrow>
            {ideas.map((idea) => {
              const sub = [idea.site, idea.minutes ? `${idea.minutes} min` : ''].filter(Boolean).join(' · ');
              const uses = idea.uses.length ? `Uses ${listJoin(idea.uses.map((u) => u.toLowerCase()))}` : '';
              return (
                <Tap
                  key={idea.url}
                  accessibilityLabel={`${idea.name}, ${sub}${uses ? `, ${uses}` : ''}. Import it`}
                  onPress={() => choose(idea)}
                  style={{ minHeight: 56, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 2 }}
                >
                  <Text style={{ fontFamily: font.semibold }}>{idea.name}</Text>
                  <Text style={{ fontSize: 12, color: colour.muted }}>{sub}</Text>
                  {uses ? <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.successText }}>{uses}</Text> : null}
                </Tap>
              );
            })}
            <Text style={{ fontSize: 13, color: colour.muted, lineHeight: 19 }}>Tap one to import it. You can check it before it’s saved.</Text>
          </>
        )}
      </View>
    </BottomSheet>
  );
}
