import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { formatShort, STEP_TITLES, stockItems } from '@/domain';
import { IngredientSearchSheet } from '@/features/shared/IngredientSearchSheet';
import { PLAN_LOAD_FAILED, usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

import { MealPicker } from './MealPicker';
import { StepBar } from './StepBar';
import { StockStep } from './StockStep';
import { usePlanView } from './usePlanView';
import { WeekStep } from './WeekStep';

/** Plan tab: the 4-step loop for the following week. Steps 3–4 (Shop, Gaps) arrive in milestone 5. */
export function PlanScreen() {
  const status = usePlan((s) => s.status);
  const stockSheet = usePlan((s) => s.stockSheet);
  const { load, next, saveStock, addStock, closeStockSheet } = usePlan();
  const p = usePlanView();
  useEffect(() => {
    void load();
  }, [load]);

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
    <Header eyebrow={`Planning ${formatShort(p.dates[0]!)} · step ${step + 1} of 4`} title={STEP_TITLES[step]}>
      <StepBar step={step} stepMax={week.stepMax} />
    </Header>
  );
  const actionBar =
    step <= 1 ? (
      <ActionBar
        primary={{ label: action.label, disabled: action.disabled, onPress: next }}
        secondary={step === 0 ? { label: 'Save', onPress: saveStock } : undefined}
      />
    ) : undefined;

  return (
    <>
      <Screen header={header} actionBar={actionBar}>
        {step === 0 ? <StockStep p={p} /> : step === 1 ? <WeekStep p={p} /> : <Placeholder milestone={5} />}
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
