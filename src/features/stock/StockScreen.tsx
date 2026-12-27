import { router } from 'expo-router';

import { stockItems } from '@/domain';
import { PlanGate, planRange } from '@/features/plan/PlanGate';
import { StockStep } from '@/features/plan/StockStep';
import { IngredientSearchSheet } from '@/features/shared/IngredientSearchSheet';
import { usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';

/**
 * Stock tab (agreed, milestone 12): the stock take, on its own tab. Once it's done, the button
 * moves on to planning.
 */
export function StockScreen() {
  const stockSheet = usePlan((s) => s.stockSheet);
  const { next, save, addStock, closeStockSheet } = usePlan();
  return (
    <PlanGate eyebrow="Stock" title="What's at home?">
      {(p) => {
        const { week, view, cat } = p;
        const done = week.step > 0;
        const primary = done
          ? { label: 'Plan your days', disabled: false, onPress: () => router.navigate('/plan') }
          : {
              label: view.action.label,
              disabled: view.action.disabled,
              onPress: () => {
                next();
                router.navigate('/plan');
              },
            };
        return (
          <>
            <Screen header={<Header eyebrow={`Planning ${planRange(p)}`} title="What's at home?" />} actionBar={<ActionBar primary={primary} secondary={{ label: 'Save', onPress: () => void save() }} />}>
              <StockStep p={p} />
            </Screen>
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
      }}
    </PlanGate>
  );
}
