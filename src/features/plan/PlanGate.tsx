import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { formatRange, formatShort, isKept } from '@/domain';
import { PLAN_LOAD_FAILED, usePlan } from '@/plan/store';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

import { usePlanView, type PlanView } from './usePlanView';

/**
 * The plan behind Stock, Plan and Shop: loaded fresh each time the tab opens (so you see what
 * others in your household saved), with a spinner or "Try again" until it's in.
 */
export function PlanGate({ eyebrow, title, onReady, children }: { eyebrow: string; title: string; onReady?: () => void; children: (p: PlanView) => ReactNode }) {
  const status = usePlan((s) => s.status);
  const load = usePlan((s) => s.load);
  const p = usePlanView();
  useOnFocus(() => {
    void load(true).then(() => onReady?.());
  });

  if (status === 'ready' && p) return <>{children(p)}</>;
  return (
    <Screen header={<Header eyebrow={eyebrow} title={title} />}>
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

/** The dates this plan has dinners for: "28 Dec–3 Jan", or "28 Dec" for one day. */
export function planRange(p: PlanView): string {
  const used = p.dates.filter((_, i) => p.week.days[i]!.meal && !isKept(p.week.days[i]!));
  const dates = used.length ? used : p.dates;
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  return dates.length === 1 ? formatShort(first) : formatRange(first, last);
}
