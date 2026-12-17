import { View } from 'react-native';

import { STEP_NAMES, stepBarLabel, type PlanStep } from '@/domain';
import { usePlan } from '@/plan/store';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, minTarget } from '@/ui/tokens';

const REACHED = '#E2A48E';
const TODO = '#DADDD5';

/** Stock · Week · Shop · Gaps. Steps already reached can be tapped. */
export function StepBar({ step, stepMax }: { step: PlanStep; stepMax: PlanStep }) {
  const goTo = usePlan((s) => s.goTo);
  return (
    <View role="navigation" aria-label="Weekly steps">
      <View role="list" style={{ flexDirection: 'row', gap: 6 }}>
        {STEP_NAMES.map((label, i) => {
          const current = i === step;
          return (
            <View role="listitem" key={label} style={{ flex: 1, minWidth: 0 }}>
              <Tap
                current={current ? 'step' : undefined}
                accessibilityLabel={stepBarLabel(i, step, stepMax)}
                onPress={() => goTo(i as PlanStep)}
                style={{ minHeight: minTarget, justifyContent: 'center', gap: 6 }}
              >
                <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? colour.primary : i <= stepMax ? REACHED : TODO }} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontFamily: current ? font.bold : font.semibold, color: current ? colour.ink : colour.muted }}>
                  {label}
                </Text>
              </Tap>
            </View>
          );
        })}
      </View>
    </View>
  );
}
