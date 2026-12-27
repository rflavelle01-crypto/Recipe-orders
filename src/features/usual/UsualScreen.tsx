import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { DAYS, dayName, defaultServes, FULLDAYS, MAX_SERVES, MIN_SERVES, NO_MEAL, pickerOptions, plural, recipeBook, usualDaySub } from '@/domain';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { PLAN_LOAD_FAILED, usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { Header } from '@/ui/Header';
import { ChevronIcon, PersonIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Stepper } from '@/ui/Stepper';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/** My setup → Usual week: your standard dinners, changed here (agreed, milestone 12; was read-only, spec 4.6). */
export function UsualScreen() {
  const status = usePlan((s) => s.status);
  const usual = usePlan((s) => s.usual);
  const load = usePlan((s) => s.load);
  const recipes = useRecipes((s) => s.recipes);
  const cat = useRecipes((s) => s.cat);
  const setUsualDay = usePlan((s) => s.setUsualDay);
  const [picking, setPicking] = useState<number | null>(null);
  const book = useMemo(() => recipeBook(recipes), [recipes]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
    <Screen header={<Header eyebrow="My setup" title="Usual week" back={{ label: 'Back to My setup', onPress: () => router.navigate('/setup') }} />}>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Your standard dinners. Tap a day to change it. Load them into a plan with Load usual.</Text>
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
                  <Tap
                    accessibilityLabel={`${FULLDAYS[i]}: ${name}, ${sub}. Change`}
                    onPress={() => setPicking(i)}
                    style={{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontFamily: font.semibold }}>{name}</Text>
                      <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text>
                    </View>
                    <ChevronIcon size={16} color={colour.muted} />
                  </Tap>
                  {d.meal && !none ? (
                    <Stepper
                      value={
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 30, justifyContent: 'center' }}>
                          <PersonIcon color={colour.ink} />
                          <Text style={{ fontSize: 14, fontFamily: font.semibold }}>{d.serves}</Text>
                        </View>
                      }
                      label={`Usually cooking for ${plural(d.serves, 'person', 'people')} on ${FULLDAYS[i]}`}
                      lessLabel="One fewer person"
                      moreLabel="One more person"
                      onLess={() => void setUsualDay(i, { ...d, serves: d.serves - 1 })}
                      onMore={() => void setUsualDay(i, { ...d, serves: d.serves + 1 })}
                      lessDisabled={d.serves <= MIN_SERVES}
                      moreDisabled={d.serves >= MAX_SERVES}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </Screen>
    <MealPickerSheet
      visible={picking !== null}
      title={`Usual ${FULLDAYS[picking ?? 0]}`}
      dayName={FULLDAYS[picking ?? 0]!}
      current={picking !== null ? (usual[picking]?.meal ?? null) : null}
      options={(query) => pickerOptions({ recipes, cat, mode: 'tonight', current: picking !== null ? (usual[picking]?.meal ?? null) : null, query })}
      onPick={(meal) => {
        const i = picking;
        setPicking(null);
        if (i === null) return;
        const r = meal === NO_MEAL ? NO_MEAL : book[meal];
        if (r) void setUsualDay(i, { meal: r === NO_MEAL ? NO_MEAL : r.id, serves: defaultServes(r) });
      }}
      onAddNew={() => {
        setPicking(null);
        useRecipes.getState().openAdd();
        router.navigate('/recipes');
      }}
      onClose={() => setPicking(null)}
    />
    </>
  );
}
