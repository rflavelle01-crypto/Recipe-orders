import * as Clipboard from 'expo-clipboard';
import { useEffect } from 'react';
import { Platform, Share, View } from 'react-native';

import { track } from '@/analytics';
import { DEMO } from '@/data/mode';
import { byAisle, packText, plural, shopProgress, shopRows, weekDemand, type ShopRow } from '@/domain';
import { useCurrent } from '@/current/store';
import { useShopNeeds } from '@/features/current/useCurrentView';
import { useHousehold } from '@/household/store';
import { appUrl } from '@/lib/appUrl';
import { myId, usePlan } from '@/plan/store';
import { SheetButton } from '@/ui/SheetButton';
import { showToast } from '@/ui/toast';
import { TickIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

export const SHOP_HINT = 'Tick each item as it goes in the trolley. Leave anything you can’t get.';
export const NOTHING_TO_BUY = 'Nothing to buy. Everything this week needs is already at home.';

const DASHED = '#A9AFA9';
const TICKED_ROW = '#F6F8F5';

const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

/** The link the shopper gets: straight to this list. */
export const shopLink = () => appUrl('/shop?from=link');

/**
 * "Send to shopper" (agreed, milestone 11): when someone shares the planner, either of you can
 * hand the list over. It opens the share sheet (or copies the link) and their Home says it's ready.
 */
function SendToShopper({ items }: { items: number }) {
  const members = useHousehold((s) => s.members);
  const loaded = useHousehold((s) => s.loaded);
  const handover = usePlan((s) => s.handover);
  useEffect(() => {
    if (!DEMO && !loaded) void useHousehold.getState().load();
  }, [loaded]);
  const other = members.find((m) => !m.isYou);
  // Hidden from the shopper once it's handed to them.
  if (DEMO || !other || (handover.by && handover.by !== myId() && !handover.doneBy)) return null;
  const sent = handover.by === myId() && !handover.doneBy;

  async function send() {
    if (!(await usePlan.getState().handOver())) return;
    const message = `Shopping list ready: ${plural(items, 'item', 'items')}. ${shopLink()}`;
    if (canShare) {
      try {
        const res = await Share.share({ message });
        if (res.action !== Share.dismissedAction) track('shop_handed_over', { items, method: 'share' });
      } catch {
        // Cancelled: their Home still says it's ready.
      }
    } else {
      await Clipboard.setStringAsync(message);
      track('shop_handed_over', { items, method: 'copy' });
      showToast('Link copied. Send it to them.');
    }
  }

  return (
    <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 10 }}>
      <Text style={{ fontSize: 14, lineHeight: 20 }}>{sent ? `Sent to ${other.email}. Their Home shows the list.` : `${other.email} doing the shop?`}</Text>
      <SheetButton kind="outline" label={sent ? 'Send again' : 'Send to shopper'} onPress={() => void send()} />
    </View>
  );
}

/** Ticks a Shop row: on the plan's list, on what confirmed dinners still need, or both. */
function tickRow(r: ShopRow) {
  const to = !r.on;
  if (r.plan && !!usePlan.getState().week?.ticked[r.key] !== to) usePlan.getState().tick(r.key);
  const cur = useCurrent.getState();
  for (const n of r.needs) {
    if (n.on === to) continue;
    if (n.weekId === cur.weekId) cur.toggleTop(n.k);
    else cur.toggleAhead(n.weekId, n.k);
  }
}

/** The shop, ticked off aisle by aisle: progress, then the items. */
export function ShopList({ rows }: { rows: ShopRow[] }) {
  const ticks = shopProgress(rows);
  return (
    <>
      <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 8 }}>
        <Text role="status" aria-live="polite" style={{ fontSize: 14, fontFamily: font.semibold }}>{ticks.label}</Text>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: colour.border, overflow: 'hidden' }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colour.success, width: `${ticks.pct}%` }} />
        </View>
      </View>

      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{SHOP_HINT}</Text>

      {byAisle(rows).map((g) => (
        <View key={g.aisle} style={{ gap: 8 }}>
          <Eyebrow size={13} role="heading" aria-level={2}>{g.aisle}</Eyebrow>
          <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
            {g.items.map((it, i) => {
              const on = it.on;
              return (
                <Tap
                  key={it.key}
                  checked={on}
                  accessibilityLabel={`${it.name}, ${it.sub}, ${packText(it)}`}
                  onPress={() => tickRow(it)}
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
    </>
  );
}

/** Step 3: the shop, with anything confirmed dinners still need (milestones 15 and 16). */
export function ShopStep({ p }: { p: PlanView }) {
  const online = usePlan((s) => s.online);
  const { view, week } = p;
  const { needs } = useShopNeeds();
  const demand = weekDemand(week.days, view.book);
  const rows = shopRows(view.list, week.ticked, needs, p.cat, (k) => week.carry.includes(k) && !demand.has(k));

  return (
    <View style={{ gap: 16 }}>
      <SendToShopper items={rows.length} />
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

      <ShopList rows={rows} />

      {rows.length === 0 ? (
        <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: DASHED, borderRadius: 14, padding: 14 }}>
          <Text style={{ fontSize: 14, color: colour.muted }}>{NOTHING_TO_BUY}</Text>
        </View>
      ) : null}
    </View>
  );
}
