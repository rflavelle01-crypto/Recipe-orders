import { useLocalSearchParams } from 'expo-router';

import { PlanScreen } from '@/features/plan/PlanScreen';

/** `/plan?step=shop` (the link 'Send to shopper' sends) opens the shop list. */
export default function PlanRoute() {
  const { step } = useLocalSearchParams<{ step?: string }>();
  return <PlanScreen openStep={step === 'shop' ? 2 : undefined} />;
}
