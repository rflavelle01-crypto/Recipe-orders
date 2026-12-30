import { useState } from 'react';

import { PlanCalendar } from '@/features/plan/PlanCalendar';
import { ShopScreen } from '@/features/shop/ShopScreen';
import { StockScreen } from '@/features/stock/StockScreen';
import { usePlan } from '@/plan/store';

/** Tests: the tab the plan's step belongs to (Stock, Plan, then Shop), as navigating would show. Walks through Plan ahead unless `guided` is off. */
export function PlanFlow({ fromLink, guided = true }: { fromLink?: boolean; guided?: boolean } = {}) {
  useState(() => usePlan.setState({ guided }));
  const step = usePlan((s) => s.week?.step ?? 0);
  return step === 0 ? <StockScreen /> : step === 1 ? <PlanCalendar /> : <ShopScreen fromLink={fromLink} />;
}
