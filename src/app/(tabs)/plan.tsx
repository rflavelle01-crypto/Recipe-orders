import { Redirect, useLocalSearchParams } from 'expo-router';

import { PlanCalendar } from '@/features/plan/PlanCalendar';

/** The Plan calendar. `/plan?step=shop` (links sent before milestone 12) opens the Shop tab. */
export default function PlanRoute() {
  const { step } = useLocalSearchParams<{ step?: string }>();
  if (step === 'shop') return <Redirect href="/shop?from=link" />;
  return <PlanCalendar />;
}
