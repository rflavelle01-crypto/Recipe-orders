import { View } from 'react-native';

import { carryLine, stockRowSub, type StockAnswer } from '@/domain';
import { usePlan } from '@/plan/store';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const STOCK_INTRO = "Check what's left from this week, and add anything else in the cupboard. What you have comes off next week's list.";

const seg = (on: boolean, value: StockAnswer) =>
  on
    ? { backgroundColor: value === 'have' ? colour.success : colour.ink, borderColor: value === 'have' ? colour.success : colour.ink, color: colour.surface }
    : { backgroundColor: colour.surface, borderColor: colour.outline, color: colour.ink };

/** Step 1: what's at home. */
export function StockStep({ p }: { p: PlanView }) {
  const { answer, openStockSheet } = usePlan();
  const { view, week, cat } = p;
  const open = view.progress.open;

  return (
    <View style={{ gap: 18 }}>
      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{STOCK_INTRO}</Text>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Eyebrow size={13} role="heading" aria-level={2}>At home</Eyebrow>
          {view.items.length ? (
            <Text style={{ fontSize: 12, fontFamily: font.semibold, color: open ? colour.primary : colour.success }}>{open ? `${open} to check` : 'All checked'}</Text>
          ) : null}
        </View>
        {view.items.length ? (
          <View role="list" style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
            {view.items.map((item, i) => {
              const c = cat[item.k];
              const label = c?.label ?? item.k;
              const cur = week.answers[item.k];
              return (
                <View
                  role="listitem"
                  key={item.k}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 8, paddingLeft: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[{ fontFamily: font.medium }, cur === 'gone' ? { color: colour.muted, textDecorationLine: 'line-through' } : null]}>{label}</Text>
                    <Text style={{ fontSize: 12, color: colour.muted }}>{stockRowSub(item, cat)}</Text>
                  </View>
                  <View role="group" aria-label={`Do you have the ${label.toLowerCase()}?`} style={{ flexDirection: 'row', gap: 6 }}>
                    {(['have', 'gone'] as const).map((v) => {
                      const s = seg(cur === v, v);
                      return (
                        <Tap
                          key={v}
                          pressed={cur === v}
                          onPress={() => answer(item.k, v)}
                          style={{ minHeight: 44, minWidth: 58, paddingHorizontal: 10, borderRadius: 22, borderWidth: 1.5, borderColor: s.borderColor, backgroundColor: s.backgroundColor, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Text style={{ fontSize: 13, fontFamily: font.semibold, color: s.color }}>{v === 'have' ? 'Have' : 'Gone'}</Text>
                        </Tap>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        <Tap
          onPress={openStockSheet}
          style={{ minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colour.primary, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>+ Add something else you have</Text>
        </Tap>
      </View>
      {week.carry.length ? (
        <View style={{ backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 14, color: colour.amberText, lineHeight: 20 }}>{carryLine(week.carry, cat)}</Text>
        </View>
      ) : null}
    </View>
  );
}
