import { router } from 'expo-router';
import { View } from 'react-native';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { planAction, stepLine } from '@/domain';
import { GapsStep } from '@/features/plan/GapsStep';
import { MealPicker } from '@/features/plan/MealPicker';
import { PlanGate, planRange } from '@/features/plan/PlanGate';
import { ShopStep } from '@/features/plan/ShopStep';
import { usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

export const SHOP_ADD_DINNERS = 'Add dinners to your plan and what they need shows up here.';

/**
 * Shop tab: one list for the plan and anything confirmed dinners still need, always up to date with
 * nothing to confirm first (agreed, milestone 17); then "Anything missing?" and Done.
 * `fromLink`: opened from the link "Send to shopper" sends.
 */
export function ShopScreen({ fromLink }: { fromLink?: boolean } = {}) {
  const finishing = usePlan((s) => s.finishing);
  const guided = usePlan((s) => s.guided);
  const { next, goTo } = usePlan();
  useOnFocus(() => void useCurrent.getState().load(true));
  const ready = () => {
    const w = usePlan.getState().week;
    // Once shopping has started, the list shows whatever step the plan was left on.
    if (w && w.stepMax >= 2 && w.step < 2) goTo(2);
    if (fromLink) track('handover_opened', { from: 'link' });
  };
  return (
    <PlanGate eyebrow="Shop" title="Shop" onReady={ready}>
      {(p) => {
        const { week, view } = p;
        const gaps = week.step === 3;
        const { dinners } = view.progress;
        const action = planAction({ ...view.progress, step: gaps ? 3 : 2 });
        const back = gaps
          ? { label: 'Back to list', onPress: () => goTo(2) }
          : guided
            ? { label: 'Back to plan', onPress: () => router.navigate('/plan') }
            : undefined;
        return (
          <>
            <Screen
              header={<Header eyebrow={guided ? stepLine(gaps ? 3 : 2) : dinners ? `Shopping for ${planRange(p)}` : 'Shopping'} title={gaps ? 'Anything missing?' : 'Shop'} back={back} />}
              actionBar={dinners ? <ActionBar primary={{ label: action.label, disabled: action.disabled || finishing, onPress: () => next(gaps ? 3 : 2) }} /> : undefined}
            >
              {gaps ? (
                <GapsStep p={p} />
              ) : (
                <View style={{ gap: 16 }}>
                  <ShopStep p={p} />
                  {dinners ? null : (
                    <>
                      <Text style={{ color: colour.muted, lineHeight: 21 }}>{SHOP_ADD_DINNERS}</Text>
                      <SheetButton kind="outline" label="Go to Plan" onPress={() => router.navigate('/plan')} />
                    </>
                  )}
                </View>
              )}
            </Screen>
            <MealPicker p={p} />
          </>
        );
      }}
    </PlanGate>
  );
}
