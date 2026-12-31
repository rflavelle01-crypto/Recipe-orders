import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useCurrent } from '@/current/store';
import { LoadFailed } from '@/features/current/LoadFailed';
import { cleanSteps, formatLong, plural, todayIn, tonightMissingLine, tonightName } from '@/domain';
import { usePlan } from '@/plan/store';
import { useCurrentView } from '@/features/current/useCurrentView';
import { RatingRow } from '@/features/shared/RatingRow';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { ActionBar } from '@/ui/ActionBar';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font, radius } from '@/ui/tokens';

export const NO_METHOD = 'No method saved';
const MISSED_TAG = { bg: colour.errorTint, fg: colour.error };

const tag = { fontSize: 13, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border } as const;

/** Tonight: the dinner's ingredients, scaled, and its method (spec 4.2). */
export function TonightScreen() {
  const v = useCurrentView();
  const t = v.tonight;
  const status = useCurrent((s) => s.status);
  const ready = status === 'ready';
  // Tonight's dinner in the plan still being made is changed there (milestone 17).
  const openPicker = () => {
    if (!v.fromPlan) return useCurrent.getState().openPicker();
    usePlan.getState().openPicker(v.today);
    router.navigate('/plan');
  };
  const cook = useCurrent((s) => s.cook);
  const cooked = !!v.week.cooked?.[v.today];
  const swap = t.kind === 'empty' ? 'Choose tonight’s dinner' : 'Swap tonight’s dinner';
  // A dinner: Cooked (agreed, milestone 13), with Swap to its left. Otherwise choosing is the action.
  const actionBar =
    t.kind === 'meal' && !v.fromPlan ? (
      <ActionBar primary={{ label: cooked ? 'Cooked' : 'Mark as cooked', disabled: !ready || cooked, onPress: cook }} secondary={{ label: 'Swap', disabled: !ready || cooked, onPress: () => openPicker() }} />
    ) : (
      <ActionBar primary={{ label: swap, disabled: !ready, onPress: () => openPicker() }} />
    );
  useEffect(() => {
    void useCurrent.getState().load();
  });
  const steps = t.kind === 'meal' ? cleanSteps(t.recipe.steps) : [];

  return (
    <Screen header={<Header eyebrow={`Tonight · ${formatLong(todayIn())}`} title={tonightName(t)} back={{ label: 'Back to Home', onPress: () => router.navigate('/') }} />} actionBar={actionBar}>
      <View style={{ gap: 14 }}>
        {status === 'error' ? <LoadFailed /> : null}
        {t.kind === 'meal' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Text style={tag}>{t.recipe.time}</Text>
              <Text style={tag}>{`For ${plural(t.serves, 'person', 'people')}`}</Text>
              {cooked ? <Text style={[tag, { backgroundColor: colour.successTint, borderColor: colour.successTint, color: colour.successText, fontFamily: font.semibold }]}>Cooked</Text> : null}
            </View>
            {cooked ? <RatingRow id={t.recipe.id} title="How was it?" from="tonight" /> : null}
            {t.missing.length ? (
              <Text role="status" style={{ backgroundColor: colour.errorTint, color: colour.error, borderRadius: 14, overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 14, fontSize: 14, lineHeight: 20 }}>
                {tonightMissingLine(t.missing)}
              </Text>
            ) : null}
            <Eyebrow size={13} role="heading" aria-level={2}>
              Ingredients
            </Eyebrow>
            <View role="list" style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
              {t.ingredients.map((i, n) => (
                <View role="listitem" key={i.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: n ? 1 : 0, borderTopColor: colour.divider }}>
                  <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium }}>{i.name}</Text>
                  {i.missing ? (
                    <Text style={{ fontSize: 13, fontFamily: font.semibold, color: MISSED_TAG.fg, backgroundColor: MISSED_TAG.bg, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 10, overflow: 'hidden' }}>To buy</Text>
                  ) : null}
                  <Text style={{ fontSize: 14, fontFamily: font.semibold }}>{i.qty}</Text>
                </View>
              ))}
            </View>
            <Eyebrow size={13} role="heading" aria-level={2} style={{ marginTop: 4 }}>
              Method
            </Eyebrow>
            {steps.length ? (
              <View role="list" style={{ gap: 8 }}>
                {steps.map((s, n) => (
                  <View role="listitem" key={n} style={{ backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                    <View aria-hidden style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colour.ink, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 13, fontFamily: font.bold, color: colour.surface }}>{n + 1}</Text>
                    </View>
                    <Text style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{s}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={{ fontSize: 14, color: colour.muted }}>{NO_METHOD}</Text>
            )}
          </>
        ) : t.kind === 'none' ? (
          <Text style={{ backgroundColor: colour.amberTint, color: colour.amberText, borderRadius: radius.card, overflow: 'hidden', padding: 18, fontSize: 15, lineHeight: 22 }}>No meal needed tonight.</Text>
        ) : (
          <Text style={{ backgroundColor: colour.surface, color: colour.muted, borderRadius: radius.card, padding: 18, fontSize: 15 }}>Nothing planned for tonight.</Text>
        )}
      </View>
    </Screen>
  );
}
