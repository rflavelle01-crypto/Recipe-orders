import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import type { PlanAheadStatus } from '@/analytics/events';
import { useCurrent } from '@/current/store';
import {
  daysBetween,
  dayLabels,
  daysToPlan,
  nextDinners,
  PLAN_AHEAD_DAYS,
  planAhead,
  planNeeds,
  stepSegments,
  dayName,
  formatLong,
  formatDay,
  missingToday,
  listJoin,
  plural,
  recipeBook,
  todayIn,
  toISODate,
  dueText,
  firstToUse,
  tonightLink,
  tonightName,
  type NextState,
  type PlanStep,
  type UpcomingDay,
} from '@/domain';
import { LoadFailed } from '@/features/current/LoadFailed';
import { useCurrentView, useShopNeeds, type CurrentView } from '@/features/current/useCurrentView';
import { useCalendar } from '@/plan/calendar';
import { useUpcoming } from '@/plan/days';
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

/** Plan ahead's status: grey, amber, blue, green. */
const NEXT_COLOUR: Record<NextState, string> = { none: colour.muted, progress: '#9A4700', ready: colour.infoText, done: colour.successText };
const NEXT_EVENT: Record<NextState, PlanAheadStatus> = { none: 'not_started', progress: 'in_progress', ready: 'ready', done: 'completed' };

/** Opens a step of planning ahead: Stock, Plan or Shop. Guided: Back and Next lead through them in order (agreed, milestone 17). */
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
  });
  const { days } = useUpcoming(COMING_WITHIN);
  const toBuy = useToBuy(p);
  const next = nextDinners(days, todayIn(), recipeBook(v.recipes));
  const handover = useHandoverCard(p);

  return (
    <Screen header={<Header eyebrow={formatLong(todayIn())} title="Home" />}>
      <View style={{ gap: 24, paddingTop: 4 }}>
        {status === 'error' ? <LoadFailed /> : null}
        <TonightCard v={v} ready={status === 'ready'} />
        {handover || (p && toBuy.length) ? (
          <Section title="Shopping">
            {handover}
            {p && toBuy.length && handover?.key !== 'ready' ? <ShopNeededCard p={p} keys={toBuy} /> : null}
          </Section>
        ) : null}
        {p ? (
          <Section title="Plan ahead">
            <PlanAheadCard p={p} days={days.slice(0, PLAN_AHEAD_DAYS)} toBuy={toBuy.length > 0} />
          </Section>
        ) : null}
        <Section title="Coming up">
          <ComingUp v={v} dinners={next} />
        </Section>
        <UseItUpCard />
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
  const missing = t.kind === 'meal' ? t.missing : [];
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
      {missing.length ? <Text style={{ fontSize: 14, fontFamily: font.medium, color: colour.error }}>{missingToday(missing)}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
        <Text style={{ fontFamily: font.medium, color: colour.primary }}>{link}</Text>
        <ChevronIcon color={colour.primary} />
      </View>
    </Tap>
  );
}

/** What planned dinners still need, in any plan: what shopped ones wait for, then the plan being made's. */
function useToBuy(p: PlanView | null): string[] {
  const { needs } = useShopNeeds();
  const keys = new Set(needs.filter((n) => !n.on).map((n) => n.k));
  if (p) {
    const from = -Math.min(0, daysBetween(todayIn(), p.dates[0]!));
    for (const day of planNeeds({ days: p.week.days, book: p.view.book, pantry: p.view.pantry, ticked: p.week.ticked }).slice(from)) for (const k of day) keys.add(k);
  }
  return [...keys];
}

/** The one shopping message on Home (agreed): a shop is needed for planned dinners. Opens the list. */
function ShopNeededCard({ p, keys }: { p: PlanView; keys: string[] }) {
  const names = keys.slice(0, 3).map((k) => (p.cat[k]?.label ?? k).toLowerCase());
  return (
    <Tap
      onPress={() => {
        track('shop_needed_opened', { items: keys.length });
        router.navigate('/shop');
      }}
      style={{ backgroundColor: colour.surface, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 17, fontFamily: font.semibold }}>Shop needed for planned dinners</Text>
        <Text style={{ fontSize: 15, color: colour.muted, lineHeight: 21 }}>{`To buy: ${keys.length > 3 ? `${names.join(', ')} and ${keys.length - 3} more` : listJoin(names)}`}</Text>
      </View>
      <ChevronIcon color={colour.muted} />
    </Tap>
  );
}

/** "Coming up" is the next three dinners in this many days; Plan has the rest. */
const COMING_WITHIN = 14;
const TAG = { swapped: { label: 'Swapped', fg: colour.ink }, confirmed: { label: 'Shopped', fg: colour.successText }, part: { label: 'Part shopped', fg: '#9A4700' }, planned: { label: 'Planned', fg: '#9A4700' }, none: null };

/** The next three dinners, whichever plan they're in. View only (agreed): tapping one opens that day in Plan, where it's changed. */
function ComingUp({ v, dinners }: { v: CurrentView; dinners: UpcomingDay[] }) {
  const book = recipeBook(v.recipes);
  const today = todayIn();
  const row = { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14 } as const;
  return (
    <View style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
      {dinners.length ? (
        dinners.map((c, i) => {
          const ahead = daysBetween(today, c.date);
          const when = ahead === 1 ? 'Tomorrow' : formatDay(c.date);
          const name = dayName(c.day!, book);
          const tag = TAG[c.status];
          return (
            <Tap
              key={c.iso}
              accessibilityLabel={`${when}: ${name}${tag ? `, ${tag.label}` : ''}. Open in Plan`}
              onPress={() => {
                track('coming_up_opened', { days_ahead: ahead });
                useCalendar.getState().show(c.iso);
                router.navigate('/plan');
              }}
              style={[row, i ? { borderTopWidth: 1, borderTopColor: colour.divider } : null]}
            >
              <Text style={{ width: 80, fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>{when}</Text>
              <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium }}>{name}</Text>
              {tag ? <Text style={{ fontSize: 13, fontFamily: font.medium, color: tag.fg }}>{tag.label}</Text> : null}
              <ChevronIcon color={colour.muted} />
            </Tap>
          );
        })
      ) : (
        <View style={row}>
          <Text style={{ color: colour.muted }}>No dinners planned</Text>
        </View>
      )}
      <Tap
        onPress={() => {
          track('home_plan_opened');
          useCalendar.getState().show(null);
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
 * shop is finished. The planner's Home: "Shop done" for the rest of the day it was finished.
 */
function useHandoverCard(p: PlanView | null) {
  const handover = usePlan((s) => s.handover);
  const finished = useCurrent((s) => s.ahead);
  const members = useHousehold((s) => s.members);
  const me = myId();
  const mine = finished.find((w) => !!w.handover?.doneBy && w.handover.by === me && w.handover.doneBy !== me && w.finished === toISODate(todayIn()));
  const kind = p && handover.by && handover.by !== me && !handover.doneBy ? 'ready' : mine ? 'done' : null;
  useEffect(() => {
    if (kind) track('handover_banner_shown', { kind });
  }, [kind]);
  if (!kind) return null;
  const who = (uid: string | null | undefined) => members.find((m) => m.userId === uid)?.email;
  const left = mine ? mine.week.missed.filter((k) => !mine.week.topped[k]).length : 0;
  const sub =
    kind === 'ready'
      ? `From ${who(handover.by) ?? 'your household'} · ${plural(p!.view.list.length, 'item', 'items')}`
      : `${who(mine!.handover!.doneBy) ?? 'They'} ${left ? `couldn’t get ${plural(left, 'item', 'items')}. Still on the list.` : 'got everything your dinners need.'}`;
  return (
    <View key={kind} role="status" style={{ backgroundColor: colour.infoTint, borderRadius: radius.card, padding: 14, gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Text role="heading" aria-level={3} style={{ fontSize: 16, fontFamily: font.semibold, color: colour.infoText }}>
          {kind === 'ready' ? 'Shopping list ready' : 'Shop done'}
        </Text>
        <Text style={{ fontSize: 14, color: colour.infoText }}>{sub}</Text>
      </View>
      {kind === 'ready' ? (
        <SheetButton
          label="Start shop"
          onPress={() => {
            track('handover_opened', { from: 'home' });
            goToPlan(2, false);
          }}
        />
      ) : null}
    </View>
  );
}

/** Plan ahead (agreed: was "Next shop"): the days still to plan, cleared ones too, and the next step. */
function PlanAheadCard({ p, days, toBuy }: { p: PlanView; days: UpcomingDay[]; toBuy: boolean }) {
  const toPlan = dayLabels(daysToPlan(days), todayIn());
  const next = planAhead({ ...p.view.progress, toPlan, toBuy });
  const go = () => {
    track('plan_ahead_tapped', { status: NEXT_EVENT[next.state], days: toPlan.length });
    useCalendar.getState().show(null);
    goToPlan(next.goTo, true);
  };
  return (
    <View style={{ backgroundColor: colour.surface, borderRadius: radius.card, padding: 14, gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 16, lineHeight: 22, fontFamily: font.semibold }}>{next.sub}</Text>
        <Text style={{ fontSize: 14, fontFamily: font.medium, color: NEXT_COLOUR[next.state] }}>{next.label}</Text>
      </View>
      {next.button ? (
        <View role="list" aria-label="Progress" style={{ flexDirection: 'row', gap: 4 }}>
          {stepSegments(next).map((sg) => (
            <View role="listitem" key={sg.label} aria-label={`${sg.label}: ${sg.state === 'done' ? 'done' : sg.state === 'current' ? 'in progress' : 'not started'}`} style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: sg.state === 'done' ? colour.success : sg.state === 'current' ? colour.ink : colour.outline }} />
              <Text style={{ fontSize: 13, fontFamily: sg.state === 'current' ? font.bold : font.semibold, color: sg.state === 'current' ? colour.ink : colour.muted }}>{sg.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {next.button ? <SheetButton label={next.button} onPress={go} /> : null}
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
