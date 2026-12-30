import { View } from 'react-native';

import { plural, recipeIdea, spareNames, stockSuggestion } from '@/domain';
import { SuggestCard, type SuggestRow } from '@/features/shared/SuggestCard';
import { useSuggestInput } from '@/features/shared/useSuggestions';
import { useSuggest } from '@/suggest/store';
import { Eyebrow } from '@/ui/Text';

/** While you're planning (agreed: moved here from Shop): a dinner from what's at home, and another idea to explore. */
export function DinnerIdeas() {
  const input = useSuggestInput();
  if (!input) return null;
  const stock = stockSuggestion(input);
  const idea = recipeIdea(input, stock?.recipe.id);
  const { show, explore } = useSuggest.getState();
  const rows: SuggestRow[] = [];
  if (stock) rows.push({ key: 'stock', label: 'From your stock', title: stock.recipe.name, note: stock.note, onPress: () => show({ recipeId: stock.recipe.id, kind: 'stock', from: 'plan' }) });
  if (idea) {
    rows.push({ key: 'idea', label: 'Something different', title: idea.recipe.name, note: [idea.recipe.time, plural(idea.recipe.ings.length, 'ingredient', 'ingredients')].filter(Boolean).join(' · '), onPress: () => show({ recipeId: idea.recipe.id, kind: 'idea', from: 'plan' }) });
    rows.push({ key: 'explore', title: 'Explore more like this', link: true, onPress: () => explore('idea', 'plan', spareNames(input), `something like ${idea.recipe.name}`) });
  }
  if (!rows.length) return null;
  return (
    <View role="region" aria-label="Dinner ideas" style={{ gap: 8 }}>
      <Eyebrow size={13} role="heading" aria-level={2}>Dinner ideas</Eyebrow>
      <SuggestCard rows={rows} />
    </View>
  );
}
