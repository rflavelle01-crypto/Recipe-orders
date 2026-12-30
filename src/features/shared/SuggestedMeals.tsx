import { useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { mealIdeas, NO_MEAL } from '@/domain';
import { usePlan } from '@/plan/store';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { SuggestCard, type SuggestRow } from './SuggestCard';
import { useSuggestInput } from './useSuggestions';

/** In the dinner picker: one like your usual, one new, and more of each online (agreed after milestone 18). */
export function SuggestedMeals({ more, not, onPick, onIdeas }: { /** Others, and online searches, too. */ more: boolean; /** Already listed above. */ not: ReadonlySet<string>; onPick: (id: string) => void; onIdeas?: (wish: string) => void }) {
  const input = useSuggestInput();
  const usual = usePlan((s) => s.usual);
  const [turn, setTurn] = useState(0);
  if (!input) return null;
  const ideas = mealIdeas(input, usual, turn, not);
  const rows: SuggestRow[] = [];
  const pick = (kind: 'usual' | 'new', id: string) => () => {
    track('suggestion_added', { kind, from: 'picker' });
    onPick(id);
  };
  const explore = (kind: 'usual' | 'new', wish: string) => () => {
    track('suggestion_explored', { kind, from: 'picker' });
    onIdeas?.(wish);
  };
  if (ideas.usual) rows.push({ key: 'usual', label: 'Like your usual', title: ideas.usual.recipe.name, note: `Similar to ${ideas.usual.like}`, onPress: pick('usual', ideas.usual.recipe.id) });
  if (ideas.fresh) rows.push({ key: 'new', label: 'Something new', title: ideas.fresh.recipe.name, note: ideas.fresh.note, onPress: pick('new', ideas.fresh.recipe.id) });
  if (more && onIdeas) {
    // One usual dinner, a different one each time.
    const names = usual.map((d) => (d.meal && d.meal !== NO_MEAL ? input.book[d.meal]?.name : undefined)).filter((n): n is string => !!n);
    const name = names.length ? names[(input.today.d + turn) % names.length] : undefined;
    if (name) rows.push({ key: 'more-usual', title: 'More like your usual, online', link: true, onPress: explore('usual', `similar to ${name}`) });
    rows.push({ key: 'more-new', title: 'New ideas online', link: true, onPress: explore('new', name ? `a change from ${name}` : 'something new') });
  }
  if (!rows.length) return null;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Eyebrow size={12} role="heading" aria-level={3}>
          Suggested
        </Eyebrow>
        {more && ideas.more ? (
          <Tap
            onPress={() => {
              setTurn(turn + 1);
              track('suggestions_changed');
            }}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
          >
            <Text style={{ fontSize: 14, fontFamily: font.medium, color: colour.primary }}>Show others</Text>
          </Tap>
        ) : null}
      </View>
      <SuggestCard rows={rows} />
    </>
  );
}
