import { router } from 'expo-router';

import { planAction, stepLine, stockItems } from '@/domain';
import { PlanGate } from '@/features/plan/PlanGate';
import { StockStep } from '@/features/plan/StockStep';
import { IngredientSearchSheet } from '@/features/shared/IngredientSearchSheet';
import { usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';

/**
 * Stock: the stock take. On its own tab it's a quick check, of food dinners need or to use soon; from
 * Plan ahead it's step 1 and checks everything, with Back and Next (agreed).
 */
export function StockScreen() {
  const stockSheet = usePlan((s) => s.stockSheet);
  const guided = usePlan((s) => s.guided);
  const { next, addStock, closeStockSheet } = usePlan();
  return (
    <PlanGate eyebrow="Stock" title="What's at home?">
      {(p) => {
        const { week, view, cat } = p;
        const action = planAction({ ...view.progress, step: 0 });
        return (
          <>
            <Screen
              header={<Header eyebrow={guided ? stepLine(0) : 'Stock'} title="What's at home?" back={guided ? { label: 'Back to Home', onPress: () => router.navigate('/') } : undefined} />}
              actionBar={
                guided ? (
                  <ActionBar
                    primary={{
                      ...action,
                      onPress: () => {
                        next(0);
                        router.navigate('/plan');
                      },
                    }}
                  />
                ) : undefined
              }
            >
              <StockStep p={p} quick={!guided} />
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
