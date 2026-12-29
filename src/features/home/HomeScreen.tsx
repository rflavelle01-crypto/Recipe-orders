import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import type { NextShopStatus } from '@/analytics/events';
import { useCurrent } from '@/current/store';
import {
  addDays,
  comingUp,
  daysBetween,
  planNeeds,
  dayName,
  formatLong,
  formatRange,
  formatShort,
  missedChip,
  listJoin,
  plural,
  recipeBook,
  todayIn,
  toISODate,
  dueText,
  firstToUse,
  tonightLink,
  tonightName,
  type ComingDay,
  type NextState,
  type PlanStep,
} from '@/domain';
import { LoadFailed } from '@/features/current/LoadFailed';
import { useCurrentView, useShopNeeds, type CurrentView } from '@/features/current/useCurrentView';
import { useCalendar } from '@/plan/calendar';
import { usePlanView, type PlanView } from '@/features/plan/usePlanView';
import { SuggestCard } from '@/features/shared/SuggestCard';
import { useSuggestInput } from '@/features/shared/useSuggestions';
import { useSuggest } from '@/suggest/store';
import { useHousehold } from '@/household/store';
import { myId, usePlan } from '@/plan/store';
import { SheetButton } from '@/ui/SheetButton';
import { Header } from '@/ui/Header';
import { ChevronIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { useOnFocus } from '@/ui/useOnFocus';
import { colour, font, radius } from '@/ui/tokens';

/** Next shop's status: grey, amber, blue, green. */
const NEXT_COLOUR: Record<NextState, string> = { none: colour.muted, progress: '#9A4700', ready: colour.infoText, done: colour.successText };
const NEXT_EVENT: Record<NextState, NextShopStatus> = { none: 'not_started', progress: 'in_progress', ready: 'ready', done: 'completed' };

/**
 * Opens a step of the plan: Stock, Plan, or Shop (list, then anything missing). From Next shop it's
 * guided: Back and Next lead through every step in order (agreed, milestone 17).
 */
function goToPlan(step: PlanStep, guided: boolean) {
  usePlan.getState().setGuided(guided);
  usePlan.getState().goTo(step);
  router.navigate(step === 0 ? '/stock' : step === 1 ? '/plan' : '/shop');
}

export function HomeScreen() {
  const v = useCurrentView();
  const p = usePlanView();
  const status = useCurrent((s) => s.status);
  // Fresh each time Home opens, so you see what others in your household changed.
  useOnFocus(() => {
    usePlan.getState().setGuided(false);
    void useCurrent.getState().load(true);
    void usePlan.getState().load(true);
    const t = todayIn();
    void useCalendar.getState().load(toISODate(addDays(t, 1)), toISODate(addDays(t, COMING_DAYS)));
  });
  const confirmed = useCalendar((s) => s.days);
  const planWeek = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  const plan = planWeek ? { weekStart: planStart, days: planWeek.days } : null;
  const coming = comingUp({ today: todayIn(), current: v.weekStart && !v.fromPlan ? { weekStart: v.weekStart, days: v.week.days } : null, confirmed, plan, count: COMING_DAYS });

  return (
    <Screen header={<Header eyebrow={formatLong(todayIn())} title="Home" />}>
      <View style={{ gap: 24, paddingTop: 4 }}>
        {status === 'error' ? <LoadFailed /> : null}
        <TonightCard v={v} ready={status === 'ready'} />
        <UseItUpCard />
        <Section title="Coming up">
          <ComingUp v={v} tomorrow={coming[0]} />
        </Section>
        <Section title="Shopping">
          {p ? <HandoverCard p={p} /> : null}
          {p ? <ShopNeededCard p={p} /> : null}
          {p ? <NextShopCard p={p} /> : null}
        </Section>
        <Section title="So far">
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Tile value={v.progress.itemsUsed.value} total={v.progress.itemsUsed.total} pct={v.progress.itemsUsed.pct} label="items used" />
            <Tile value={v.progress.dinnersCooked.value} total={v.progress.dinnersCooked.total} pct={v.progress.dinnersCooked.pct} label="dinners cooked" />
          </View>
        </Section>
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View role="region" aria-label={title} style={{ gap: 10 }}>
      <Eyebrow size={13} role="heading" aria-level={2}>
        {title}
      </Eyebrow>
      {children}
    </View>
  );
}

/** Food close to its use-by date, and a dinner that uses it (agreed, milestone 18). */
function UseItUpCard() {
  const input = useSuggestInput();
  const found = input ? firstToUse(input) : null;
  if (!input || !found) return null;
  const { item, suggestion: s } = found;
  const label = input.cat[item.k]?.label ?? item.k;
  return (
    <Section title="Use it up">
      <SuggestCard
        rows={[
          ...(s
            ? [{ key: 'recipe', label: `${label} · ${dueText(item.useBy, input.today)}`, title: s.recipe.name, note: s.note, onPress: () => useSuggest.getState().show({ recipeId: s.recipe.id, kind: 'use_up', from: 'home', until: item.useBy }) }]
            : []),
          {
            key: 'explore',
            label: s ? undefined : `${label} · ${dueText(item.useBy, input.today)}`,
            title: s ? 'Explore other ideas' : 'Explore dinners that use it',
            link: true,
            onPress: () => useSuggest.getState().explore('use_up', 'home', [label], ''),
          },
        ]}
      />
    </Section>
  );
}

function TonightCard({ v, ready }: { v: CurrentView; ready: boolean }) {
  const t = v.tonight;
  const name = tonightName(t);
  const link = tonightLink(t);
  const missing = t.kind === 'meal' ? t.missing.length : 0;
  const open = () => {
    track('home_tonight_opened');
    // An empty day opens the picker; a dinner or "No meal needed" opens Tonight (prototype).
    if (t.kind === 'empty') {
      if (ready) useCurrent.getState().openPicker();
    } else router.navigate('/tonight');
  };
  return (
    // No separate label: the button is named by what it shows, so voice control can use what's on
    // screen (WCAG 2.5.3): "Tonight, Spaghetti bolognese, 40 min, For 2, Ingredients and method".
    <Tap onPress={open} style={{ backgroundColor: colour.surface, borderRadius: radius.tonight, paddingVertical: 18, paddingHorizontal: 18, gap: 4 }}>
      <Text style={{ fontSize: 14, fontFamily: font.semibold, color: colour.primary }}>Tonight</Text>
      <Text style={{ fontFamily: font.display, fontSize: 26, lineHeight: 31 }}>{name}</Text>
      {t.kind === 'meal' ? <Text style={{ color: colour.muted }}>{[t.recipe.time, `For ${t.serves}`, ...(v.week.cooked?.[v.today] ? ['Cooked'] : [])].join(' · ')}</Text> : null}
      {missing ? <Text style={{ fontSize: 14, fontFamily: font.medium, color: colour.error }}>{missedChip(missing)}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
        <Text style={{ fontFamily: font.medium, color: colour.primary }}>{link}</Text>
        <ChevronIcon color={colour.primary} />
      </View>
    </Tap>
  );
}

/**
 * Says a shop is needed for planned dinners, and opens it (agreed after milestone 18: was the "Need a
 * top-up shop?" question). Counts what shopped plans still need and what the plan being made has to buy.
 */
function ShopNeededCard({ p }: { p: PlanView }) {
  const { needs } = useShopNeeds();
  const keys = new Set(needs.filter((n) => !n.on).map((n) => n.k));
  // Once its shop has started, the Next shop card says so.
  if (p.view.next.goTo < 2) {
    const from = -Math.min(0, daysBetween(todayIn(), p.dates[0]!));
    for (const day of planNeeds({ days: p.week.days, book: p.view.book, pantry: p.view.pantry, ticked: p.week.ticked }).slice(from)) for (const k of day) keys.add(k);
  }
  if (!keys.size) return null;
  const names = [...keys].slice(0, 3).map((k) => (p.cat[k]?.label ?? k).toLowerCase());
  return (
    <Tap
      onPress={() => {
        track('shop_needed_opened', { items: keys.size });
        router.navigate('/shop');
      }}
      style={{ backgroundColor: colour.surface, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 17, fontFamily: font.semibold }}>Shop needed for planned dinners</Text>
        <Text style={{ fontSize: 15, color: colour.muted, lineHeight: 21 }}>{`To buy: ${keys.size > 3 ? `${names.join(', ')} and ${keys.size - 3} more` : listJoin(names)}`}</Text>
      </View>
      <ChevronIcon color={colour.muted} />
    </Tap>
  );
}

/** "Coming up" is tomorrow; Plan has the rest. */
const COMING_DAYS = 1;
const TAG = { swapped: { label: 'Swapped', fg: colour.ink }, confirmed: { label: 'Shopped', fg: colour.successText }, planned: { label: 'Planned', fg: '#9A4700' }, none: null };

/** Opens the picker for a coming day: here for this plan, on the Plan tab for the others. */
function changeComing(c: ComingDay) {
  const s = c.source;
  if (s.kind === 'current') return useCurrent.getState().openPicker(s.index);
  if (s.kind === 'plan') usePlan.getState().openPicker(s.index);
  else {
    const day = useCalendar.getState().days[c.iso];
    if (day) useCalendar.getState().openPicker(day);
  }
  router.navigate('/plan');
}

/** Tomorrow's dinner, whichever plan it's in: tap to change or choose it. Then a way into Plan. */
function ComingUp({ v, tomorrow: c }: { v: CurrentView; tomorrow?: ComingDay }) {
  const date = addDays(todayIn(), 1);
  const name = c ? dayName(c.day, recipeBook(v.recipes)) : 'Nothing planned';
  const tag = c ? TAG[c.status] : null;
  const change = () => {
    if (c) return changeComing(c);
    // In no plan yet: the plan being made takes it in, and its picker opens.
    void usePlan.getState().planDate(toISODate(date));
    router.navigate('/plan');
  };
  const row = { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14 } as const;
  return (
    <View style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
      <Tap accessibilityLabel={`Tomorrow: ${name}${tag ? `, ${tag.label}. Change` : '. Choose'}`} onPress={change} style={row}>
        <Text style={{ width: 72, fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>Tomorrow</Text>
        <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium, color: tag ? colour.ink : colour.muted }}>{name}</Text>
        {tag ? <Text style={{ fontSize: 13, fontFamily: font.medium, color: tag.fg }}>{tag.label}</Text> : null}
        <ChevronIcon color={colour.muted} />
      </Tap>
      <Tap
        onPress={() => {
          track('home_plan_opened');
          router.navigate('/plan');
        }}
        style={[row, { borderTopWidth: 1, borderTopColor: colour.divider }]}
      >
        <Text style={{ flex: 1, color: colour.primary, fontFamily: font.medium }}>Open plan</Text>
        <ChevronIcon color={colour.primary} />
      </Tap>
    </View>
  );
}

/**
 * Hand over the shop (agreed, milestone 11). The shopper's Home: "Shopping list ready", until the
 * shop is finished. The planner's Home: "Shop done" once the shopper finishes, until the plan is set.
 */
function HandoverCard({ p }: { p: PlanView }) {
  const handover = usePlan((s) => s.handover);
  const members = useHousehold((s) => s.members);
  const me = myId();
  const kind =
    handover.by && handover.by !== me && !handover.doneBy && p.week.stepMax >= 2 && p.week.step <= 2
      ? 'ready'
      : handover.by === me && handover.doneBy && handover.doneBy !== me
        ? 'done'
        : null;
  useEffect(() => {
    if (kind) track('handover_banner_shown', { kind });
  }, [kind]);
  if (!kind) return null;
  const who = (uid: string | null) => members.find((m) => m.userId === uid)?.email;
  const t = p.view.ticks;
  const sub =
    kind === 'ready'
      ? `From ${who(handover.by) ?? 'your household'} · ${plural(p.view.list.length, 'item', 'items')}`
      : `${who(handover.doneBy) ?? 'They'} got ${t.got} of ${p.view.list.length}${p.view.list.length - t.got ? ` · ${p.view.list.length - t.got} not got` : ''}`;
  const go = () => {
    if (kind === 'ready') track('handover_opened', { from: 'home' });
    goToPlan(kind === 'ready' ? 2 : 3, kind === 'done');
  };
  return (
    <View role="status" style={{ backgroundColor: colour.infoTint, borderRadius: radius.card, padding: 14, gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Text role="heading" aria-level={3} style={{ fontSize: 16, fontFamily: font.semibold, color: colour.infoText }}>
          {kind === 'ready' ? 'Shopping list ready' : 'Shop done'}
        </Text>
        <Text style={{ fontSize: 14, color: colour.infoText }}>{sub}</Text>
      </View>
      <SheetButton label={kind === 'ready' ? 'Start shop' : 'Check gaps'} onPress={go} />
    </View>
  );
}

function NextShopCard({ p }: { p: PlanView }) {
  const next = p.view.next;
  const go = () => {
    track('next_shop_cta_tapped', { status: NEXT_EVENT[next.state] });
    goToPlan(next.goTo, true);
  };
  return (
    <View style={{ backgroundColor: colour.surface, borderRadius: radius.card, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text role="heading" aria-level={3} style={{ fontSize: 16, fontFamily: font.semibold }}>
            Next shop
          </Text>
          <Text style={{ fontSize: 13, color: colour.muted }}>{p.dates.length === 1 ? formatShort(p.dates[0]!) : formatRange(p.dates[0]!, p.dates[p.dates.length - 1]!)}</Text>
        </View>
        <Text style={{ fontSize: 14, fontFamily: font.medium, color: NEXT_COLOUR[next.state] }}>{next.label}</Text>
      </View>
      <View role="list" aria-label="Progress" style={{ flexDirection: 'row', gap: 4 }}>
        {p.view.segments.map((sg) => (
          <View role="listitem" key={sg.label} aria-label={`${sg.label}: ${sg.state === 'done' ? 'done' : sg.state === 'current' ? 'in progress' : 'not started'}`} style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: sg.state === 'done' ? colour.success : sg.state === 'current' ? colour.ink : colour.outline }} />
            <Text style={{ fontSize: 12, fontFamily: sg.state === 'current' ? font.bold : font.semibold, color: sg.state === 'current' ? colour.ink : colour.muted }}>{sg.label}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 14 }}>{next.sub}</Text>
      <SheetButton label={next.button} onPress={go} />
    </View>
  );
}

function Tile({ value, total, pct, label }: { value: number; total: number; pct: number; label: string }) {
  return (
    <View aria-label={`${value} of ${total} ${label}`} style={{ flex: 1, backgroundColor: colour.surface, borderRadius: radius.card, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Text style={{ fontFamily: font.display, fontSize: 28, lineHeight: 28 }}>{value}</Text>
        <Text style={{ fontSize: 14, color: colour.muted }}>{`/ ${total}`}</Text>
      </View>
      <Text style={{ fontSize: 13, color: colour.muted }}>{label}</Text>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: colour.border, overflow: 'hidden' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colour.success, width: `${pct}%` }} />
      </View>
    </View>
  );
}
