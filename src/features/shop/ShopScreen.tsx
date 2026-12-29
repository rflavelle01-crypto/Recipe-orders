import { router } from 'expo-router';
import { View } from 'react-native';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { shopRows } from '@/domain';
import { useCurrentView, useShopNeeds } from '@/features/current/useCurrentView';
import { GapsStep } from '@/features/plan/GapsStep';
import { MealPicker } from '@/features/plan/MealPicker';
import { PlanGate, planRange } from '@/features/plan/PlanGate';
import { ShopList, ShopStep } from '@/features/plan/ShopStep';
import { usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

export const SHOP_THIS_WEEK = 'Confirm your plan to add its shopping here.';
export const SHOP_NOT_READY = 'Confirm your plan to make the shopping list.';

/**
 * Shop tab (agreed, milestone 12): once the plan is confirmed, the list (with Send to shopper),
 * then "Anything missing?" and Done. Before that, a pointer to the Plan tab.
 * `fromLink`: opened from the link "Send to shopper" sends.
 */
export function ShopScreen({ fromLink }: { fromLink?: boolean } = {}) {
  const finishing = usePlan((s) => s.finishing);
  const { next, save, goTo } = usePlan();
  // What confirmed dinners still need is part of the shop (agreed, milestones 15 and 16).
  const { cat } = useCurrentView();
  const { needs, ahead } = useShopNeeds();
  useOnFocus(() => void useCurrent.getState().load(true));
  const ready = () => {
    const w = usePlan.getState().week;
    if (!w || w.stepMax < 2) return;
    // The list shows from the Shop tab whatever step the plan was left on.
    if (w.step < 2) goTo(2);
    if (fromLink) track('handover_opened', { from: 'link' });
  };
  return (
    <PlanGate eyebrow="Shop" title="Shop" onReady={ready}>
      {(p) => {
        const { week, view } = p;
        if (week.stepMax < 2 && needs.length) {
          return (
            <Screen header={<Header eyebrow={ahead ? 'Shopping for your confirmed dinners' : 'Shopping for this week’s dinners'} title="Shop" />}>
              <View style={{ gap: 16 }}>
                <ShopList rows={shopRows([], {}, needs, cat)} />
                <Text style={{ color: colour.muted, lineHeight: 21 }}>{SHOP_THIS_WEEK}</Text>
                <SheetButton kind="outline" label="Go to Plan" onPress={() => router.navigate('/plan')} />
              </View>
            </Screen>
          );
        }
        if (week.stepMax < 2) {
          return (
            <Screen header={<Header eyebrow="Shop" title="Shop" />}>
              <View style={{ gap: 12 }}>
                <Text style={{ color: colour.muted, lineHeight: 21 }}>{SHOP_NOT_READY}</Text>
                <SheetButton kind="outline" label="Go to Plan" onPress={() => router.navigate('/plan')} />
              </View>
            </Screen>
          );
        }
        const gaps = week.step === 3;
        const action = view.action;
        return (
          <>
            <Screen
              header={<Header eyebrow={`Shopping for ${planRange(p)}`} title={gaps ? 'Anything missing?' : 'Shop'} />}
              actionBar={
                <ActionBar
                  primary={{ label: action.label, disabled: action.disabled || finishing, onPress: next }}
                  secondary={gaps ? { label: 'Back to list', onPress: () => goTo(2) } : { label: 'Save', onPress: () => void save() }}
                />
              }
            >
              {gaps ? <GapsStep p={p} /> : <ShopStep p={p} />}
            </Screen>
            <MealPicker p={p} />
          </>
        );
      }}
    </PlanGate>
  );
}
