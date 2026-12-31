import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { addDays, byUseBy, carryLine, daysBetween, formatDay, formatQty, fromISODate, stepFor, stockRowSub, todayIn, toISODate, USE_SOON_DAYS, type Catalogue, type StockSeed } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Stepper } from '@/ui/Stepper';
import { track } from '@/analytics';
import { usePlan } from '@/plan/store';
import { TickIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const STOCK_INTRO = 'Tick what’s there. The rest counts as gone.';

export const STOCK_HINT = 'Tick what’s there. Tap an item to change it.';

/** What's at home, with anything dated at the top (agreed). `guided`: from Plan ahead, where what isn't ticked counts as gone. */
export function StockStep({ p, guided }: { p: PlanView; guided?: boolean }) {
  const { answer, openStockSheet } = usePlan();
  const [editing, setEditing] = useState<StockSeed | null>(null);
  const { view, week, cat } = p;
  const { items } = view;
  const have = items.filter((i) => week.answers[i.k] === 'have').length;
  const { dated, rest } = byUseBy(items);
  const today = todayIn();
  useEffect(() => {
    if (dated.length) track('stock_use_by_shown', { items: dated.length });
  }, [dated.length]);

  return (
    <View style={{ gap: 18 }}>
      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{guided ? STOCK_INTRO : STOCK_HINT}</Text>
      {[{ title: 'Use by', list: dated }, { title: 'At home', list: rest }].map(({ title, list }, g) => list.length || g ? (
      <View key={title} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Eyebrow size={13} role="heading" aria-level={2}>{title}</Eyebrow>
          {items.length && (g === 0 || !dated.length) ? (
            <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>{`${have} of ${items.length} there`}</Text>
          ) : null}
        </View>
        {list.length ? (
          <View role="list" style={{ backgroundColor: colour.surface, borderRadius: 16, overflow: 'hidden' }}>
            {list.map((item, i) => {
              const c = cat[item.k];
              const label = c?.label ?? item.k;
              const cur = week.answers[item.k];
              const soon = !!item.useBy && cur !== 'gone' && daysBetween(today, fromISODate(item.useBy)) <= USE_SOON_DAYS;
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
                    <Text style={{ fontSize: 13, color: soon ? colour.amberText : colour.muted, fontFamily: soon ? font.semibold : font.body }}>{stockRowSub(item, cat)}</Text>
                  </Tap>
                  <Tap
                    checked={cur === 'have'}
                    accessibilityLabel={`${label} is there`}
                    onPress={() => answer(item.k, cur === 'have' ? 'gone' : 'have')}
                    style={{ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: cur === 'have' ? colour.success : colour.checkboxBorder, backgroundColor: cur === 'have' ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
                      {cur === 'have' ? <TickIcon size={16} color={colour.surface} /> : null}
                    </View>
                  </Tap>
                </View>
              );
            })}
          </View>
        ) : null}
        {g ? (
        <Tap
          onPress={openStockSheet}
          style={{ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>+ Add an item</Text>
        </Tap>
        ) : null}
      </View>
      ) : null)}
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
