import { useOnFocus } from '@/ui/useOnFocus';
import { useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { track } from '@/analytics';

import { formatRange, formatShort, STEP_TITLES, stockItems } from '@/domain';
import { IngredientSearchSheet } from '@/features/shared/IngredientSearchSheet';
import { PLAN_LOAD_FAILED, usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

import { GapsStep } from './GapsStep';
import { MealPicker } from './MealPicker';
import { ShopStep } from './ShopStep';
import { StepBar } from './StepBar';
import { StockStep } from './StockStep';
import { usePlanView } from './usePlanView';
import { WeekStep } from './WeekStep';

/** Plan tab: the 4-step loop for the following week. */
export function PlanScreen({ openStep }: { openStep?: 2 } = {}) {
  const status = usePlan((s) => s.status);
  const stockSheet = usePlan((s) => s.stockSheet);
  const finishing = usePlan((s) => s.finishing);
  const { load, next, save, addStock, closeStockSheet } = usePlan();
  const p = usePlanView();
  // Fresh each time the tab opens, so you see what others in your household saved.
  // Opened from the shopper's link: straight to the list, once the fresh copy is in.
  const opened = useRef(false);
  useOnFocus(() => {
    void load(true).then(() => {
      const w = usePlan.getState().week;
      if (!openStep || opened.current || !w) return;
      opened.current = true;
      if (w.stepMax >= openStep) {
        usePlan.getState().goTo(openStep);
        track('handover_opened', { from: 'link' });
      }
    });
  });

  if (status !== 'ready' || !p) {
    return (
      <Screen header={<Header eyebrow="Plan" title="Plan" />}>
        {status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{PLAN_LOAD_FAILED}</Text>
            <SheetButton kind="outline" label="Try again" onPress={() => void load(true)} />
          </View>
        ) : (
          <ActivityIndicator accessibilityLabel="Loading your plan" color={colour.primary} style={{ marginTop: 24 }} />
        )}
      </Screen>
    );
  }

  const { week, view, cat } = p;
  const step = week.step;
  const action = view.action;
  const header = (
    <Header eyebrow={`Planning ${p.dates.length === 1 ? formatShort(p.dates[0]!) : formatRange(p.dates[0]!, p.dates[p.dates.length - 1]!)} · step ${step + 1} of 4`} title={STEP_TITLES[step]}>
      <StepBar step={step} stepMax={week.stepMax} />
    </Header>
  );
  const actionBar = (
    <ActionBar
      primary={{ label: action.label, disabled: action.disabled || finishing, onPress: next }}
      secondary={{ label: 'Save', onPress: () => void save() }}
    />
  );

  return (
    <>
      <Screen header={header} actionBar={actionBar}>
        {step === 0 ? <StockStep p={p} /> : step === 1 ? <WeekStep p={p} /> : step === 2 ? <ShopStep p={p} /> : <GapsStep p={p} />}
      </Screen>
      <MealPicker p={p} />
      <IngredientSearchSheet
        visible={stockSheet}
        title="Add to stock take"
        cat={cat}
        taken={stockItems(week.stock, week.extra).map((i) => i.k)}
        onPick={addStock}
        onClose={closeStockSheet}
      />
    </>
  );
}
