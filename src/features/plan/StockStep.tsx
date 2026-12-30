import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { addDays, carryLine, formatDay, formatQty, fromISODate, quickCheck, stepFor, stockRowSub, todayIn, toISODate, type Catalogue, type StockAnswer, type StockSeed } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Stepper } from '@/ui/Stepper';
import { track } from '@/analytics';
import { useSuggestInput } from '@/features/shared/useSuggestions';
import { usePlan } from '@/plan/store';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const STOCK_INTRO = 'What you have comes off the shop. Tap an item to change how much is left or add a use-by date.';

const seg = (on: boolean, value: StockAnswer) =>
  on
    ? { backgroundColor: value === 'have' ? colour.success : colour.ink, borderColor: value === 'have' ? colour.success : colour.ink, color: colour.surface }
    : { backgroundColor: colour.surface, borderColor: colour.outline, color: colour.ink };

export const NOTHING_TO_CHECK = 'Nothing to check just now.';
export const QUICK_INTRO = 'A quick check: food your dinners use, or to use soon. Tap an item to change how much is left or add a use-by date.';

/** What's at home. `quick`: only what's worth checking now, with the rest a tap away. */
export function StockStep({ p, quick }: { p: PlanView; quick?: boolean }) {
  const { answer, openStockSheet } = usePlan();
  const [editing, setEditing] = useState<StockSeed | null>(null);
  const { view, week, cat } = p;
  const input = useSuggestInput();
  const [all, setAll] = useState(false);
  const picked = quick && input ? quickCheck(input) : view.items;
  const items = all ? view.items : picked;
  const open = items.filter((i) => !week.answers[i.k]).length;
  const checking = quick ? picked.length : null;
  useEffect(() => {
    if (checking !== null) track('stock_quick_check_shown', { items: checking });
  }, [checking]);

  return (
    <View style={{ gap: 18 }}>
      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{quick ? QUICK_INTRO : STOCK_INTRO}</Text>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Eyebrow size={13} role="heading" aria-level={2}>At home</Eyebrow>
          {items.length ? (
            <Text style={{ fontSize: 12, fontFamily: font.semibold, color: open ? colour.primary : colour.success }}>{open ? `${open} to check` : 'All checked'}</Text>
          ) : null}
        </View>
        {items.length ? (
          <View role="list" style={{ backgroundColor: colour.surface, borderRadius: 16, overflow: 'hidden' }}>
            {items.map((item, i) => {
              const c = cat[item.k];
              const label = c?.label ?? item.k;
              const cur = week.answers[item.k];
              return (
                <View
                  role="listitem"
                  key={item.k}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 8, paddingLeft: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}
                >
                  <Tap
                    accessibilityLabel={`${label}, ${stockRowSub(item, cat)}. Change how much`}
                    onPress={() => setEditing(item)}
                    style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', gap: 2 }}
                  >
                    <Text style={[{ fontFamily: font.medium }, cur === 'gone' ? { color: colour.muted, textDecorationLine: 'line-through' } : null]}>{label}</Text>
                    <Text style={{ fontSize: 12, color: colour.muted }}>{stockRowSub(item, cat)}</Text>
                  </Tap>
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
        ) : quick ? (
          <View style={{ backgroundColor: colour.surface, borderRadius: 16, padding: 14 }}>
            <Text style={{ fontSize: 14, color: colour.muted }}>{NOTHING_TO_CHECK}</Text>
          </View>
        ) : null}
        {quick && picked.length < view.items.length ? (
          <Tap
            onPress={() => {
              if (!all) track('stock_all_shown', { items: view.items.length });
              setAll(!all);
            }}
            style={{ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colour.primary, fontFamily: font.semibold }}>{all ? 'Show the quick check' : `Show all ${view.items.length} items`}</Text>
          </Tap>
        ) : null}
        <Tap
          onPress={openStockSheet}
          style={{ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>+ Add something else you have</Text>
        </Tap>
      </View>
      {week.carry.length ? (
        <View style={{ backgroundColor: colour.amberTint, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 14, color: colour.amberText, lineHeight: 20 }}>{carryLine(week.carry, cat)}</Text>
        </View>
      ) : null}
      <QtySheet item={editing} cat={cat} onClose={() => setEditing(null)} />
    </View>
  );
}

/** Live stock (agreed, milestone 13): how much is left, or used up. */
function QtySheet({ item, cat, onClose }: { item: StockSeed | null; cat: Catalogue; onClose: () => void }) {
  const [q, setQ] = useState(0);
  const [k, setK] = useState<string | null>(null);
  const [useBy, setUseBy] = useState<string | null>(null);
  // A different item opens with its own amount.
  if (item && item.k !== k) {
    setK(item.k);
    setQ(item.q);
    setUseBy(item.useBy ?? null);
  }
  if (!item && k) setK(null);
  const c = item ? cat[item.k] : undefined;
  const unit = c?.unit ?? '';
  const step = stepFor(unit);
  const label = c?.label ?? item?.k ?? '';
  // Each tap is kept as you make it (milestone 17).
  const change = (next: number) => {
    setQ(next);
    if (item) usePlan.getState().setQty(item.k, next);
  };
  // The next seven days, plus a date already set outside them.
  const today = todayIn();
  const dates = Array.from({ length: 7 }, (_, i) => toISODate(addDays(today, i)));
  if (useBy && !dates.includes(useBy)) dates.push(useBy);
  const dateLabel = (iso: string) => (iso === dates[0] ? 'Today' : iso === dates[1] ? 'Tomorrow' : formatDay(fromISODate(iso)));
  const pickDate = (iso: string | null) => {
    setUseBy(iso);
    if (item) usePlan.getState().setUseBy(item.k, iso);
  };
  return (
    <BottomSheet visible={!!item} title={label} onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>How much is left?</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Stepper
            value={<Text style={{ minWidth: 80, textAlign: 'center', fontSize: 18, fontFamily: font.semibold }}>{formatQty(q, unit)}</Text>}
            label={`${label}: ${formatQty(q, unit)} left`}
            lessLabel={`${formatQty(step, unit)} less`}
            moreLabel={`${formatQty(step, unit)} more`}
            onLess={() => change(Math.max(step, Math.round((q - step) * 2) / 2))}
            onMore={() => change(Math.round((q + step) * 2) / 2)}
            lessDisabled={q <= step}
            moreDisabled={false}
          />
        </View>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Use by</Text>
        <View role="group" aria-label={`${label}: use by`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[null, ...dates].map((iso) => {
            const on = iso === useBy;
            return (
              <Tap
                key={iso ?? 'none'}
                pressed={on}
                onPress={() => pickDate(iso)}
                style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? colour.primary : colour.surface }}
              >
                <Text style={{ fontSize: 14, fontFamily: font.medium, color: on ? colour.surface : colour.ink }}>{iso ? dateLabel(iso) : 'No date'}</Text>
              </Tap>
            );
          })}
        </View>
        <SheetButton
          kind="outline"
          label="Used up"
          onPress={() => {
            if (item) usePlan.getState().setQty(item.k, 0);
            onClose();
          }}
        />
      </View>
    </BottomSheet>
  );
}
