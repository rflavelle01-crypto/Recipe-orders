import { View } from 'react-native';

import { byAisle, packText } from '@/domain';
import { usePlan } from '@/plan/store';
import { TickIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const SHOP_HINT = 'Tick each item as it goes in the trolley. Leave anything you can’t get.';
export const NOTHING_TO_BUY = 'Nothing to buy. Everything this week needs is already at home.';

const DASHED = '#A9AFA9';
const TICKED_ROW = '#F6F8F5';

/** Step 3: the shop, ticked off aisle by aisle. */
export function ShopStep({ p }: { p: PlanView }) {
  const { tick, online } = usePlan();
  const { view, week } = p;

  return (
    <View style={{ gap: 16 }}>
      <View role="group" aria-label="How are you shopping?" style={{ flexDirection: 'row', gap: 8 }}>
        <Tap pressed onPress={() => {}} style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 2, borderColor: colour.ink, backgroundColor: colour.ink, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          <Text style={{ fontFamily: font.semibold, color: colour.surface }}>In store</Text>
          <Text style={{ fontSize: 12, color: colour.border }}>Tick as you shop</Text>
        </Tap>
        <Tap
          pressed={false}
          // Greyed out and announced as unavailable, but a tap still says it's coming (prototype).
          unavailable
          onPress={online}
          style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: colour.outline, backgroundColor: colour.divider, alignItems: 'center', justifyContent: 'center', gap: 2 }}
        >
          <Text style={{ fontFamily: font.semibold, color: colour.muted }}>Online</Text>
          <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.muted }}>Coming soon</Text>
        </Tap>
      </View>

      <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 8 }}>
        <Text role="status" aria-live="polite" style={{ fontSize: 14, fontFamily: font.semibold }}>{view.ticks.label}</Text>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: colour.border, overflow: 'hidden' }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colour.success, width: `${view.ticks.pct}%` }} />
        </View>
      </View>

      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{SHOP_HINT}</Text>

      {byAisle(view.list).map((g) => (
        <View key={g.aisle} style={{ gap: 8 }}>
          <Eyebrow size={13} role="heading" aria-level={2}>{g.aisle}</Eyebrow>
          <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
            {g.items.map((it, i) => {
              const on = !!week.ticked[it.key];
              return (
                <Tap
                  key={it.key}
                  checked={on}
                  accessibilityLabel={`${it.name}, ${it.sub}, ${packText(it)}`}
                  onPress={() => tick(it.key)}
                  style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider, backgroundColor: on ? TICKED_ROW : colour.surface }}
                >
                  <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: on ? colour.success : colour.checkboxBorder, backgroundColor: on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <TickIcon size={16} color={colour.surface} /> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[{ fontFamily: font.medium }, on ? { color: colour.muted, textDecorationLine: 'line-through' } : null]}>{it.name}</Text>
                    <Text style={{ fontSize: 12, color: colour.muted }}>{it.sub}</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>{packText(it)}</Text>
                </Tap>
              );
            })}
          </View>
        </View>
      ))}

      {view.list.length === 0 ? (
        <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: DASHED, borderRadius: 14, padding: 14 }}>
          <Text style={{ fontSize: 14, color: colour.muted }}>{NOTHING_TO_BUY}</Text>
        </View>
      ) : null}
    </View>
  );
}
