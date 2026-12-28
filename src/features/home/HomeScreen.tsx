import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import type { NextShopStatus } from '@/analytics/events';
import { useCurrent } from '@/current/store';
import {
  addDays,
  comingUp,
  dayName,
  DAYS,
  formatLong,
  formatRange,
  formatShort,
  FULLDAYS,
  missedChip,
  plural,
  recipeBook,
  todayIn,
  toISODate,
  tonightLink,
  tonightName,
  topUpCount,
  weekdayIndex,
  type ComingDay,
  type NextState,
  type PlanStep,
} from '@/domain';
import { LoadFailed } from '@/features/current/LoadFailed';
import { useCurrentView, type CurrentView } from '@/features/current/useCurrentView';
import { useCalendar } from '@/plan/calendar';
import { usePlanView, type PlanView } from '@/features/plan/usePlanView';
import { useHousehold } from '@/household/store';
import { myId, usePlan } from '@/plan/store';
import { SheetButton } from '@/ui/SheetButton';
import { Header } from '@/ui/Header';
import { ArrowIcon, ChevronIcon, TickIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { useOnFocus } from '@/ui/useOnFocus';
import { colour, font, radius } from '@/ui/tokens';

const DARK_TEXT = '#C9CDC5';
const MISSED_CHIP = { bg: '#F7C1AB', fg: '#4A1503' };
const TOPUP_LEFT = { bg: colour.errorTint, fg: '#6E1E07' };
const ALL_GOT = { bg: colour.successTint, fg: colour.successText };
const TICKED_ROW = '#F6F8F5';
const SEGMENT_TODO = '#DADDD5';

/** Next week's status pill: grey, amber, blue, green. */
const NEXT_PILL: Record<NextState, { bg: string; fg: string }> = {
  none: { bg: colour.divider, fg: '#3F4641' },
  progress: { bg: colour.amberTint, fg: colour.amberText },
  ready: { bg: colour.infoTint, fg: colour.infoText },
  done: { bg: colour.successTint, fg: colour.successText },
};
const NEXT_EVENT: Record<NextState, NextShopStatus> = { none: 'not_started', progress: 'in_progress', ready: 'ready', done: 'completed' };

/** Opens the tab for a step of the plan: Stock, Plan, or Shop (list, then anything missing). */
function goToPlan(step: PlanStep) {
  usePlan.getState().goTo(step);
  router.navigate(step === 0 ? '/stock' : step === 1 ? '/plan' : '/shop');
}

export function HomeScreen() {
  const v = useCurrentView();
  const p = usePlanView();
  const status = useCurrent((s) => s.status);
  // Fresh each time Home opens, so you see what others in your household changed.
  useOnFocus(() => {
    void useCurrent.getState().load(true);
    void usePlan.getState().load(true);
    const t = todayIn();
    void useCalendar.getState().load(toISODate(addDays(t, 1)), toISODate(addDays(t, COMING_DAYS)));
  });
  const confirmed = useCalendar((s) => s.days);
  const planWeek = usePlan((s) => s.week);
  const planStart = usePlan((s) => s.weekStart);
  const plan = planWeek ? { weekStart: planStart, days: planWeek.days } : null;
  const coming = comingUp({ today: todayIn(), current: v.weekStart ? { weekStart: v.weekStart, days: v.week.days } : null, confirmed, plan, count: COMING_DAYS });

  return (
    <Screen header={<Header eyebrow={formatLong(todayIn())} title="Home" />}>
      <View style={{ gap: 24, paddingTop: 4 }}>
        {status === 'error' ? <LoadFailed /> : null}
        <TonightCard v={v} ready={status === 'ready'} />
        {coming.length ? (
          <Section title="Coming up">
            <ComingUp v={v} days={coming} />
          </Section>
        ) : null}
        <Section title="Shopping">
          {p ? <HandoverCard p={p} /> : null}
          {v.topUp.length ? <TopUpCard v={v} /> : null}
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
    <Tap onPress={open} style={{ backgroundColor: colour.ink, borderRadius: radius.tonight, overflow: 'hidden' }}>
      <View style={{ paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, gap: 8 }}>
        <Eyebrow style={{ color: DARK_TEXT, letterSpacing: 0.72 }}>Tonight</Eyebrow>
        <Text style={{ fontFamily: font.display, fontSize: 28, lineHeight: 31, color: colour.surface }}>{name}</Text>
        {t.kind === 'meal' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[t.recipe.time, `For ${t.serves}`, ...(v.week.cooked?.[v.today] ? ['Cooked'] : [])].map((c) => (
              <Text key={c} style={{ fontSize: 13, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: colour.darkChip, color: colour.border }}>
                {c}
              </Text>
            ))}
            {missing ? (
              <Text style={{ fontSize: 13, fontFamily: font.semibold, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: MISSED_CHIP.bg, color: MISSED_CHIP.fg }}>
                {missedChip(missing)}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: colour.darkChip, paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 15, fontFamily: font.semibold, color: missing ? MISSED_CHIP.bg : colour.border }}>{link}</Text>
        <ArrowIcon size={20} color={missing ? MISSED_CHIP.bg : colour.border} />
      </View>
    </Tap>
  );
}

function TopUpCard({ v }: { v: CurrentView }) {
  const toggle = useCurrent((s) => s.toggleTop);
  const count = topUpCount(v.topUp);
  const pill = v.topUp.some((t) => !t.on) ? TOPUP_LEFT : ALL_GOT;
  return (
    <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: radius.card, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colour.divider }}>
        <Text role="heading" aria-level={3} style={{ fontSize: 16, fontFamily: font.semibold }}>
          Top-up list
        </Text>
        <Text role="status" aria-live="polite" style={{ fontSize: 12, fontFamily: font.bold, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: pill.bg, color: pill.fg }}>
          {count}
        </Text>
      </View>
      {v.topUp.map((it, i) => (
        <Tap
          key={it.k}
          checked={it.on}
          accessibilityLabel={`${it.name}, ${it.sub}, ${it.packLabel}`}
          onPress={() => toggle(it.k)}
          style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider, backgroundColor: it.on ? TICKED_ROW : colour.surface }}
        >
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: it.on ? colour.success : colour.checkboxBorder, backgroundColor: it.on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
            {it.on ? <TickIcon color={colour.surface} /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[{ fontFamily: font.medium }, it.on ? { color: colour.muted, textDecorationLine: 'line-through' } : null]}>{it.name}</Text>
            <Text style={{ fontSize: 12, color: colour.muted }}>{it.sub}</Text>
          </View>
          <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>{it.packLabel}</Text>
        </Tap>
      ))}
    </View>
  );
}

/** How many days after today "Coming up" shows. */
const COMING_DAYS = 7;
const TAG = { swapped: { label: 'Swapped', bg: colour.divider, fg: colour.ink },  confirmed: { label: 'Confirmed', bg: colour.successTint, fg: colour.successText }, planned: { label: 'Planned', bg: colour.amberTint, fg: colour.amberText } };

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

/**
 * The next days from every plan (agreed fix after milestone 14): this plan's, other finished
 * plans' (Confirmed), and the plan being made (Planned). Tap one to change it.
 */
function ComingUp({ v, days }: { v: CurrentView; days: ComingDay[] }) {
  const book = recipeBook(v.recipes);
  return (
    <View role="list" style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: radius.card, overflow: 'hidden' }}>
      {days.map((c, n) => {
        const { date, day: d } = c;
        const name = dayName(d, book);
        const tag = TAG[c.status];
        return (
          <View role="listitem" key={c.iso}>
            <Tap
              accessibilityLabel={`${FULLDAYS[weekdayIndex(date)]} ${formatShort(date)}: ${name}, ${tag.label}. Change`}
              onPress={() => changeComing(c)}
              style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: n ? 1 : 0, borderTopColor: colour.divider }}
            >
              <Text style={{ width: 64, fontSize: 13, fontFamily: font.semibold, color: colour.muted }}>{`${DAYS[weekdayIndex(date)]} ${date.d}`}</Text>
              <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium }}>{name}</Text>
              <Text style={{ fontSize: 11, fontFamily: font.bold, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: tag.bg, color: tag.fg }}>{tag.label}</Text>
              <ChevronIcon color={colour.muted} />
            </Tap>
          </View>
        );
      })}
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
    goToPlan(kind === 'ready' ? 2 : 3);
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
  const pill = NEXT_PILL[next.state];
  const go = () => {
    track('next_shop_cta_tapped', { status: NEXT_EVENT[next.state] });
    goToPlan(next.goTo);
  };
  return (
    <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: radius.card, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text role="heading" aria-level={3} style={{ fontSize: 16, fontFamily: font.semibold }}>
            Next shop
          </Text>
          <Text style={{ fontSize: 13, color: colour.muted }}>{p.dates.length === 1 ? formatShort(p.dates[0]!) : formatRange(p.dates[0]!, p.dates[p.dates.length - 1]!)}</Text>
        </View>
        <Text style={{ fontSize: 12, fontFamily: font.bold, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: pill.bg, color: pill.fg }}>{next.label}</Text>
      </View>
      <View role="list" aria-label="Progress" style={{ flexDirection: 'row', gap: 4 }}>
        {p.view.segments.map((sg) => (
          <View role="listitem" key={sg.label} aria-label={`${sg.label}: ${sg.state === 'done' ? 'done' : sg.state === 'current' ? 'in progress' : 'not started'}`} style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: sg.state === 'done' ? colour.success : sg.state === 'current' ? colour.primary : SEGMENT_TODO }} />
            <Text style={{ fontSize: 12, fontFamily: sg.state === 'current' ? font.bold : font.semibold, color: sg.state === 'current' ? colour.ink : colour.muted }}>{sg.label}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 14 }}>{next.sub}</Text>
      <Tap onPress={go} style={{ minHeight: 44, borderRadius: 22, backgroundColor: colour.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
        <Text style={{ fontSize: 15, fontFamily: font.semibold, color: colour.surface }}>{next.button}</Text>
      </Tap>
    </View>
  );
}

function Tile({ value, total, pct, label }: { value: number; total: number; pct: number; label: string }) {
  return (
    <View aria-label={`${value} of ${total} ${label}`} style={{ flex: 1, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: radius.card, padding: 14, gap: 8 }}>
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
