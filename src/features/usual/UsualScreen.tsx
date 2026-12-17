import { useEffect, useMemo } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { DAYS, dayName, NO_MEAL, recipeBook, usualDaySub } from '@/domain';
import { PLAN_LOAD_FAILED, usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/** Usual: the standard week, read-only (spec 4.6). */
export function UsualScreen() {
  const status = usePlan((s) => s.status);
  const usual = usePlan((s) => s.usual);
  const load = usePlan((s) => s.load);
  const recipes = useRecipes((s) => s.recipes);
  const book = useMemo(() => recipeBook(recipes), [recipes]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen header={<Header eyebrow="Your standards" title="Usual week" />}>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Your standard dinners. Load them into a week from the Week step.</Text>
        {status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{PLAN_LOAD_FAILED}</Text>
            <SheetButton kind="outline" label="Try again" onPress={() => void load(true)} />
          </View>
        ) : status !== 'ready' ? (
          <ActivityIndicator accessibilityLabel="Loading your usual week" color={colour.primary} style={{ marginTop: 24 }} />
        ) : (
          <View role="list" aria-label="Usual week" style={{ gap: 8 }}>
            {usual.map((d, i) => {
              const none = d.meal === NO_MEAL;
              const name = dayName(d, book);
              const sub = usualDaySub(d, book);
              return (
                <View
                  key={DAYS[i]}
                  role="listitem"
                  style={{ borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, backgroundColor: none ? colour.amberTint : colour.surface, borderColor: none ? colour.amberBorder : colour.border }}
                >
                  <Text style={{ width: 40, fontSize: 12, fontFamily: font.semibold, color: colour.muted, textTransform: 'uppercase' }}>{DAYS[i]}</Text>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontFamily: font.semibold }}>{name}</Text>
                    <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </Screen>
  );
}
