import { View } from 'react-native';

import { STEP_NAMES, stepBarLabel, type PlanStep } from '@/domain';
import { usePlan } from '@/plan/store';
import { TickIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, minTarget } from '@/ui/tokens';

const TODO = '#DADDD5';

/**
 * Stock · Days · Shop · Gaps, as buttons (agreed, milestone 11): the current step filled, steps you
 * can go back to outlined with a tick, steps not reached yet greyed out.
 */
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
                disabled={i > stepMax}
                accessibilityLabel={stepBarLabel(i, step, stepMax)}
                onPress={() => goTo(i as PlanStep)}
                style={{
                  minHeight: minTarget,
                  borderRadius: minTarget / 2,
                  borderWidth: 1.5,
                  borderColor: current ? colour.primary : i <= stepMax ? colour.primary : TODO,
                  borderStyle: i <= stepMax ? 'solid' : 'dashed',
                  backgroundColor: current ? colour.primary : colour.surface,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  paddingHorizontal: 4,
                }}
              >
                {i < stepMax && !current ? <TickIcon color={colour.primary} /> : null}
                <Text numberOfLines={1} style={{ fontSize: 13, fontFamily: current ? font.bold : font.semibold, color: current ? colour.surface : i <= stepMax ? colour.primary : colour.muted }}>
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
