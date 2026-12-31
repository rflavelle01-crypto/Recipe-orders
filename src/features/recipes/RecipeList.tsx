import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useRecipes } from '@/recipes/store';
import { noRecipeMatch, RATING_LABEL, recipeBook, recipesEyebrow, recipeSub, searchRecipes, weekUse } from '@/domain';
import { usePlan } from '@/plan/store';
import { Header } from '@/ui/Header';
import { ChevronIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { SearchField } from '@/ui/SearchField';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';

export const LOAD_FAILED = 'We couldn’t load your recipes. Check your connection and try again.';

export function RecipeList() {
  const { status, recipes, open, openAdd, load } = useRecipes();
  const [query, setQuery] = useState('');
  const rows = searchRecipes(recipes, query);
  // The green tag shows which days each recipe is on in the week being planned.
  const planDays = usePlan((s) => s.week?.days);
  const weekTags = useMemo(() => (planDays ? weekUse(planDays, recipeBook(recipes)) : {}), [planDays, recipes]);

  return (
    <Screen header={<Header eyebrow={status === 'ready' ? recipesEyebrow(recipes.length) : undefined} title="Recipes" back={{ label: 'Back to My setup', onPress: () => router.navigate('/setup') }} onNew={status === 'ready' ? openAdd : undefined} />}>
      {status === 'error' ? (
        <View style={{ gap: 12 }}>
          <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{LOAD_FAILED}</Text>
          <SheetButton kind="outline" label="Try again" onPress={() => void load(true)} />
        </View>
      ) : status !== 'ready' ? (
        <ActivityIndicator accessibilityLabel="Loading recipes" color={colour.primary} style={{ marginTop: 24 }} />
      ) : (
        <View style={{ gap: 12 }}>
          <SearchField value={query} onChange={setQuery} label="Search recipes" placeholder="Search recipes" />
          <View role="list" aria-label="Your recipes" style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
            {rows.map((r, i) => {
              const tag = weekTags[r.id]?.join(', ');
              return (
                <View role="listitem" key={r.id}>
                  <Tap
                    onPress={() => open(r.id)}
                    style={{ minHeight: 64, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider, paddingVertical: 10, paddingLeft: 14, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontFamily: font.semibold }}>{r.name}</Text>
                      <Text style={{ fontSize: 13, color: colour.muted }}>{recipeSub(r)}</Text>
                      {r.rating ? <Text style={{ fontSize: 13, fontFamily: font.semibold, color: r.rating === 'favourite' ? colour.successText : colour.muted }}>{RATING_LABEL[r.rating]}</Text> : null}
                    </View>
                    {tag ? (
                      <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.successText, backgroundColor: colour.successTint, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10 }}>{tag}</Text>
                    ) : null}
                    <ChevronIcon size={16} color={colour.muted} />
                  </Tap>
                </View>
              );
            })}
          </View>
          {query.trim() && !rows.length ? <Text style={{ fontSize: 14, color: colour.muted, paddingVertical: 6, paddingHorizontal: 2 }}>{noRecipeMatch(query)}</Text> : null}
        </View>
      )}
    </Screen>
  );
}
