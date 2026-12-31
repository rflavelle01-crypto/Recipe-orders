import { View } from 'react-native';

import { likeChoices, SOMETHING_NEW } from '@/domain';
import { useIdeas } from '@/ideas/store';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { SearchField } from '@/ui/SearchField';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

const SITES = [
  { id: 'google', name: 'Google' },
  { id: 'bbc_good_food', name: 'BBC Good Food' },
] as const;

/** Looking on other sites (agreed): what for, where, then paste what you found. */
export function IdeaLinks() {
  const recipes = useRecipes((s) => s.recipes);
  const usual = usePlan((s) => s.usual);
  const { term, setTerm, visit, pasteLink, requested, requesting, requestFailed, request } = useIdeas();
  const chips = [{ label: 'Something new', term: SOMETHING_NEW }, ...likeChoices(recipes, usual, 3).map((r) => ({ label: `Like ${r.name}`, term: r.name }))];
  return (
    <>
      <SearchField value={term} onChange={setTerm} label="What to search for" placeholder="What do you fancy?" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {chips.map((c) => (
          <Tap key={c.label} pressed={term === c.term} onPress={() => setTerm(c.term)} style={{ minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 14, backgroundColor: colour.surface, borderWidth: 1, borderColor: term === c.term ? colour.primary : colour.outline }}>
            <Text style={{ fontSize: 15, fontFamily: font.semibold, color: term === c.term ? colour.primary : colour.ink }}>{c.label}</Text>
          </Tap>
        ))}
      </View>
      <Eyebrow size={12} role="heading" aria-level={3}>
        Search on
      </Eyebrow>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SITES.map((s) => (
          <Tap key={s.id} accessibilityRole="link" accessibilityLabel={`Search ${s.name}, opens in a new tab`} onPress={() => visit(s.id)} style={{ flex: 1, minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: colour.primary }}>
            <Text style={{ fontFamily: font.semibold, color: colour.surface }}>{s.name}</Text>
          </Tap>
        ))}
      </View>
      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Found one? Copy its link and come back.</Text>
      <SheetButton kind="outline" label="Paste a recipe link" onPress={() => void pasteLink()} />
      <View style={{ borderTopWidth: 1, borderColor: colour.border, marginTop: 4, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: font.semibold }}>Ideas picked for you</Text>
          <Text role="status" style={{ fontSize: 13, color: requestFailed ? colour.error : colour.muted, lineHeight: 18 }}>{requested ? 'Coming soon. You’ve asked for this.' : requestFailed ? 'That didn’t send. Try again.' : 'Coming soon'}</Text>
        </View>
        {requested ? null : (
          <Tap accessibilityLabel="Request ideas picked for you" disabled={requesting} onPress={() => void request()} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.outline }}>
            <Text style={{ fontFamily: font.semibold }}>Request</Text>
          </Tap>
        )}
      </View>
    </>
  );
}
