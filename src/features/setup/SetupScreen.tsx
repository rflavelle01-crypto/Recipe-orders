import { router } from 'expo-router';
import type { ComponentType } from 'react';
import { useMemo } from 'react';
import { View } from 'react-native';

import { DEMO } from '@/data/mode';
import { plural, recipeBook } from '@/domain';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { Header } from '@/ui/Header';
import { ChevronIcon, RecipesIcon, RepeatIcon, StockIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

/**
 * My setup (agreed, milestone 12): the things you set once and change now and then. Recipes,
 * household items (the regulars), your usual week, and who you share the planner with.
 */
export function SetupScreen() {
  const recipes = useRecipes((s) => s.recipes);
  const regulars = usePlan((s) => s.regulars);
  const usual = usePlan((s) => s.usual);
  const book = useMemo(() => recipeBook(recipes), [recipes]);
  useOnFocus(() => {
    void useRecipes.getState().load();
    void usePlan.getState().load();
  });
  const usualCount = usual.filter((d) => d.meal && (d.meal === 'none' || book[d.meal])).length;

  return (
    <Screen header={<Header eyebrow="Set once, change any time" title="My setup" />}>
      <View style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
        <Row first Icon={RecipesIcon} title="Recipes" sub={plural(recipes.length, 'recipe', 'recipes')} onPress={() => router.navigate('/recipes')} />
        <Row Icon={StockIcon} title="Household items" sub={`${plural(regulars.length, 'item', 'items')} · ${regulars.filter((r) => r.on).length} on every shop`} onPress={() => router.navigate('/items')} />
        <Row Icon={RepeatIcon} title="Usual week" sub={`${usualCount} of 7 days set`} onPress={() => router.navigate('/usual')} />
      </View>
      {DEMO ? null : (
        <View style={{ marginTop: 24 }}>
          <HouseholdSection />
        </View>
      )}
    </Screen>
  );
}

function Row({ Icon, title, sub, first, onPress }: { first?: boolean; Icon: ComponentType<{ color: string }>; title: string; sub: string; onPress: () => void }) {
  return (
    <Tap
      onPress={onPress}
      style={{ minHeight: 64, borderTopWidth: first ? 0 : 1, borderTopColor: colour.divider, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colour.background, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color={colour.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: font.semibold }}>{title}</Text>
        <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text>
      </View>
      <ChevronIcon color={colour.muted} />
    </Tap>
  );
}
