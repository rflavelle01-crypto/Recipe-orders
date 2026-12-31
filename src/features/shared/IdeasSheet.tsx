import { ActivityIndicator, View } from 'react-native';

import { likeChoices, likeWish, listJoin, newWish, recipeBook } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { IdeaLinks } from './IdeaLinks';

export const IDEAS_SEARCHING = 'Searching. This can take a minute.';

/** Dinner ideas online (agreed, milestone 14): the ideas found, for one day. */
export function IdeasSheet() {
  const { visible, status, ideas, error, dayName, have, wish, about, asked, retry, again, choose, close } = useIdeas();
  const forWhat = about ? '' : wish ? `“${wish}”` : have.length ? `using ${listJoin(have.slice(0, 4).map((h) => h.toLowerCase()))}${have.length > 4 ? ' and more' : ''}` : '';
  return (
    <BottomSheet visible={visible} title={`Ideas for ${dayName}`} onClose={close}>
      <View style={{ gap: 10 }}>
        {about && status !== 'choose' ? <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{about}</Text> : null}
        {forWhat && status !== 'choose' && status !== 'links' ? <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{`Dinners ${forWhat}.`}</Text> : null}
        {status === 'links' ? (
          <IdeaLinks />
        ) : status === 'choose' ? (
          <Choose />
        ) : status === 'searching' ? (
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
                  style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 2 }}
                >
                  <Text style={{ fontFamily: font.semibold }}>{idea.name}</Text>
                  <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text>
                  {uses ? <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.successText }}>{uses}</Text> : null}
                </Tap>
              );
            })}
            <Text style={{ fontSize: 13, color: colour.muted, lineHeight: 19 }}>Tap one to import it.</Text>
          </>
        )}
        {asked && (status === 'ready' || status === 'error') ? <SheetButton kind="outline" label="Search for something else" onPress={again} /> : null}
      </View>
    </BottomSheet>
  );
}

/** What to look for (agreed): something new, or like a dinner you know. */
function Choose() {
  const recipes = useRecipes((s) => s.recipes);
  const usual = usePlan((s) => s.usual);
  const look = useIdeas((s) => s.look);
  const row = { minHeight: 52, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, justifyContent: 'center' } as const;
  return (
    <>
      <Tap onPress={() => void look('new', newWish(usual, recipeBook(recipes)), 'Something new')} style={row}>
        <Text style={{ fontFamily: font.semibold, color: colour.primary }}>Something new</Text>
      </Tap>
      <Eyebrow size={12} role="heading" aria-level={3}>
        Or something like
      </Eyebrow>
      {likeChoices(recipes, usual).map((r) => (
        <Tap key={r.id} accessibilityLabel={`Something like ${r.name}`} onPress={() => void look('like', likeWish(r.name), `Like ${r.name}`)} style={row}>
          <Text style={{ fontFamily: font.semibold }}>{r.name}</Text>
        </Tap>
      ))}
    </>
  );
}
