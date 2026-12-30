import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { useCurrent } from '@/current/store';
import { planAction, plural, REGULAR_PREFIX, shopProgress, stepLine } from '@/domain';
import { PlanGate, planRange } from '@/features/plan/PlanGate';
import type { PlanView } from '@/features/plan/usePlanView';
import { ShopStep, useShopRows } from '@/features/plan/ShopStep';
import { usePlan } from '@/plan/store';
import { BottomSheet } from '@/ui/BottomSheet';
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
 * nothing to confirm first (agreed, milestone 17). Finish at any time: what isn't ticked stays on it.
 * `fromLink`: opened from the link "Send to shopper" sends.
 */
export function ShopScreen({ fromLink }: { fromLink?: boolean } = {}) {
  const { goTo } = usePlan();
  useOnFocus(() => void useCurrent.getState().load(true));
  const ready = () => {
    const w = usePlan.getState().week;
    // Once shopping has started, the list shows whatever step the plan was left on.
    if (w && w.stepMax >= 2 && w.step < 2) goTo(2);
    if (fromLink) track('handover_opened', { from: 'link' });
  };
  return <PlanGate eyebrow="Shop" title="Shop" onReady={ready}>{(p) => <Shop p={p} />}</PlanGate>;
}

function Shop({ p }: { p: PlanView }) {
  const finishing = usePlan((s) => s.finishing);
  const guided = usePlan((s) => s.guided);
  const finish = usePlan((s) => s.finish);
  // Everything on the list counts, whichever plan it's for.
  const ticks = shopProgress(useShopRows(p));
  const { progress } = p.view;
  const { dinners } = progress;
  // With no dinners planned, there's something to finish once a household item is ticked.
  const household = Object.entries(p.week.ticked).some(([k, on]) => on && k.startsWith(REGULAR_PREFIX));
  const action = planAction({ ...progress, step: 2, listCount: ticks.got + ticks.notGot, ticked: ticks.got });
  const back = guided ? { label: 'Back to plan', onPress: () => router.navigate('/plan') } : undefined;
  // Finishing sets the days and can't be undone, so it asks first when most of the list isn't got (agreed).
  const [asking, setAsking] = useState(false);
  const tapFinish = () => {
    if (!dinners || ticks.notGot <= ticks.got) return void finish(ticks);
    track('finish_shop_warned', { not_got: ticks.notGot });
    setAsking(true);
  };
  return (
    <>
      <Screen
        header={<Header eyebrow={guided ? stepLine(2) : dinners ? `Shopping for ${planRange(p)}` : 'Shopping'} title="Shop" back={back} />}
        actionBar={dinners || household ? <ActionBar primary={{ label: action.label, disabled: action.disabled || finishing, onPress: tapFinish }} /> : undefined}
      >
        <View style={{ gap: 16 }}>
          <ShopStep p={p} />
          {dinners ? null : (
            <>
              <Text style={{ color: colour.muted, lineHeight: 21 }}>{SHOP_ADD_DINNERS}</Text>
              <SheetButton kind="outline" label="Go to Plan" onPress={() => router.navigate('/plan')} />
            </>
          )}
        </View>
      </Screen>
      <BottomSheet visible={asking} title={`Finish with ${plural(ticks.notGot, 'item', 'items')} not got?`} onClose={() => setAsking(false)}>
        <View style={{ gap: 12 }}>
          <Text style={{ color: colour.muted, lineHeight: 21 }}>They stay on your list, and dinners waiting for them won’t say Shopped until you’ve got them.</Text>
          <SheetButton
            label="Finish shop"
            onPress={() => {
              setAsking(false);
              void finish(ticks);
            }}
          />
          <SheetButton kind="outline" label="Keep shopping" onPress={() => setAsking(false)} />
        </View>
      </BottomSheet>
    </>
  );
}
