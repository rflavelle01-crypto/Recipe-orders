import { View } from 'react-native';

import { formatDay, formatShort, FULLDAYS, gapText, weekdayIndex, type CalDate } from '@/domain';
import { usePlan } from '@/plan/store';
import { RepeatIcon, TickIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const GAPS_INTRO = "These dinners are missing something you didn't get. Choose what to do with each one.";
const DASHED = '#A9AFA9';
const OPEN_BORDER = '#E2A48E';

/** "Once you're done, Home shows this week from Mon 21 Dec." */
export const repeatLine = (start: CalDate) => `Once you’re done, Home shows this plan from ${formatDay(start)}.`;

/** Step 4: anything missing after the shop. */
export function GapsStep({ p }: { p: PlanView }) {
  const { fix, openSwap } = usePlan();
  const { view, week, cat, dates } = p;

  return (
    <View style={{ gap: 14 }}>
      {view.gaps.length === 0 ? (
        <View style={{ backgroundColor: colour.successTint, borderRadius: 16, padding: 18, gap: 6 }}>
          <Text style={{ fontFamily: font.display, fontSize: 22, color: colour.successText }}>Every recipe is covered</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colour.successText }}>{"You got everything this week's dinners need."}</Text>
        </View>
      ) : (
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{GAPS_INTRO}</Text>
      )}

      {view.gaps.map((g) => {
        const choice = week.fixes[g.day];
        const text = gapText(g, choice, cat);
        const seg = (on: boolean) =>
          on ? { backgroundColor: colour.ink, borderColor: colour.ink, color: colour.surface } : { backgroundColor: colour.surface, borderColor: colour.outline, color: colour.ink };
        const button = (label: string, onPress: () => void, pressed?: boolean) => {
          const s = seg(!!pressed);
          return (
            <Tap
              pressed={pressed}
              onPress={onPress}
              style={{ flex: 1, minWidth: 0, minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: s.borderColor, backgroundColor: s.backgroundColor, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <Text numberOfLines={1} style={{ fontSize: 13, fontFamily: font.semibold, color: s.color }}>{label}</Text>
            </Tap>
          );
        };
        return (
          <View
            key={g.day}
            role="region"
            aria-label={`${FULLDAYS[weekdayIndex(dates[g.day]!)]}: ${g.recipe.name}`}
            style={{ backgroundColor: colour.surface, borderRadius: 16, padding: 14, gap: 10, borderWidth: choice ? 1 : 1.5, borderColor: choice ? colour.border : OPEN_BORDER }}
          >
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 12, fontFamily: font.semibold, letterSpacing: 0.6, textTransform: 'uppercase', color: colour.muted }}>
                {`${FULLDAYS[weekdayIndex(dates[g.day]!)]} ${formatShort(dates[g.day]!)}`}
              </Text>
              <Text role="heading" aria-level={2} style={{ fontSize: 17, fontFamily: font.semibold }}>{g.recipe.name}</Text>
              <Text style={{ fontSize: 14, fontFamily: font.medium, color: colour.error }}>{text.missing}</Text>
            </View>
            <View role="group" aria-label={`What to do about ${g.recipe.name}`} style={{ flexDirection: 'row', gap: 6 }}>
              {button('Swap meal', () => openSwap(g.day))}
              {button('Buy later', () => fix(g.day, 'later'), choice === 'later')}
              {button('Cook without', () => fix(g.day, 'without'), choice === 'without')}
            </View>
            {text.resolved ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TickIcon color={colour.successText} />
                <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.successText }}>{text.status}</Text>
              </View>
            ) : null}
          </View>
        );
      })}

      <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: DASHED, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RepeatIcon color={colour.muted} />
        <Text style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{repeatLine(dates[0]!)}</Text>
      </View>
    </View>
  );
}
