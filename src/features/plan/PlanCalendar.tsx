import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import type { ConfirmedDay } from '@/data/backend';
import {
  addDays,
  DAYS,
  dayLabels,
  dayName,
  daysBetween,
  daysToPlan,
  dinnerOf,
  formatRange,
  formatShort,
  freedLine,
  fromHome,
  fromISODate,
  FULLDAYS,
  isKept,
  listJoin,
  MAX_SERVES,
  MIN_SERVES,
  mondayOf,
  pickerOptions,
  PLAN_AHEAD_DAYS,
  planAction,
  planDaySub,
  planHint,
  planNeeds,
  plural,
  readyLine,
  recipeBook,
  shoppedNeeds,
  shoppedStatus,
  showUnused,
  stepLine,
  stockMatches,
  todayIn,
  toISODate,
  toPlanLine,
  unusedLine,
  isSwapped,
  isSwappedInPlan,
  weekdayIndex,
  type CalDate,
  type Day,
  type DayStatus,
} from '@/domain';
import { useCurrent } from '@/current/store';
import { MealPickerSheet } from '@/features/shared/MealPickerSheet';
import { useHouseFood } from '@/features/shared/useSuggestions';
import { useShopNeeds } from '@/features/current/useCurrentView';
import { useCalendar } from '@/plan/calendar';
import { ALL_DAYS, useUpcoming } from '@/plan/days';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { BackIcon, ChevronIcon, PersonIcon, TickIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font, minTarget, radius } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

import { MealPicker } from './MealPicker';
import { DinnerIdeas } from './DinnerIdeas';
import { PlanGate } from './PlanGate';
import { useShopRows } from './ShopStep';
import type { PlanView } from './usePlanView';

/** How far back and ahead the calendar goes, in weeks from this one. */
const WEEKS_BACK = 8;
const WEEKS_AHEAD = 7;

type Cell = {
  date: CalDate;
  iso: string;
  past: boolean;
  today: boolean;
  /** Index in the plan being made, if the date is in it. */
  plan?: number;
  /** A finished plan's day, when the date isn't in the plan being made. */
  confirmed?: ConfirmedDay;
  /** What the day shows. */
  day: Day | null;
  status: DayStatus;
};

const STATUS: Record<Cell['status'], { label: string; dot: string; fg: string } | null> = {
  confirmed: { label: 'Shopped', dot: colour.success, fg: colour.successText },
  part: { label: 'Part shopped', dot: '#9A4700', fg: '#9A4700' },
  swapped: { label: 'Swapped', dot: colour.ink, fg: colour.ink },
  planned: { label: 'Planned', dot: '#C25A00', fg: '#9A4700' },
  none: null,
};

/**
 * Plan tab (agreed, milestone 12): a calendar of your days. A week strip shows what's shopped and
 * planned; the week's days are listed below. Tap any day from today on to choose or change its
 * dinner; past days are view only. Everything saves as you go and the shop follows, so there's
 * nothing to confirm; from Plan ahead it's step 2, with Back and Next (agreed, milestone 17).
 */
export function PlanCalendar() {
  return <PlanGate eyebrow="Plan" title="Plan">{(p) => <Calendar p={p} />}</PlanGate>;
}

function Calendar({ p }: { p: PlanView }) {
  const today = todayIn();
  const thisMonday = mondayOf(today);
  const weekOf = (d: CalDate) => Math.max(0, Math.floor(daysBetween(thisMonday, d) / 7));
  const [offset, setOffset] = useState(() => weekOf(p.dates[0]!));
  // Opens at the first day still to plan (agreed), or the day tapped in Home's Coming up.
  const soon = useUpcoming(PLAN_AHEAD_DAYS);
  const toPlan = daysToPlan(soon.days);
  const showing = useCalendar((s) => s.showing);
  const [opened, setOpened] = useState<string | null>(null);
  const openAt = showing ?? (soon.ready ? 'first' : null);
  if (openAt && openAt !== opened) {
    setOpened(openAt);
    if (showing) setOffset(weekOf(fromISODate(showing)));
    else if (toPlan.length) setOffset(weekOf(toPlan[0]!.date));
  }
  const monday = addDays(thisMonday, offset * 7);
  const from = toISODate(monday);
  const to = toISODate(addDays(monday, 6));
  const confirmed = useCalendar((s) => s.days);
  const guided = usePlan((s) => s.guided);
  const { next, loadUsual, serves, planDate, openPicker, toggleRegular } = usePlan();
  const regulars = usePlan((s) => s.regulars);
  const needsShop = useShopNeeds().needs.some((n) => !n.on);
  const { view, week, cat } = p;

  useEffect(() => {
    void useCalendar.getState().load(from, to);
  }, [from, to, week.stepMax]);

  const unusedShown = showUnused(view);
  const unusedCount = unusedShown ? view.unused.length : 0;
  useEffect(() => {
    if (unusedCount) track('unused_stock_warning_shown', { count: unusedCount });
  }, [unusedCount]);

  const cells: Cell[] = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(monday, i);
        const iso = toISODate(date);
        const at = daysBetween(p.dates[0]!, date);
        const past = daysBetween(today, date) < 0;
        const base = { date, iso, past, today: daysBetween(today, date) === 0 };
        if (at >= 0 && at < week.days.length) {
          const d = week.days[at]!;
          return { ...base, plan: at, day: d, status: isSwappedInPlan(d) ? 'swapped' : !d.meal ? 'none' : d.bought ? 'confirmed' : 'planned' } as Cell;
        }
        const c = confirmed[iso];
        if (c) return { ...base, confirmed: c, day: c.day, status: isSwapped(c.day) ? 'swapped' : c.day.meal ? 'confirmed' : 'none' } as Cell;
        return { ...base, day: null, status: 'none' } as Cell;
      }),
    // `monday` and `today` change with `from` and the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from, p.dates, week.days, confirmed],
  );

  // What was missed in the shop, for the days already shopped for.
  useOnFocus(() => void useCurrent.getState().load(true));
  const current = useCurrent((s) => s.week);
  const currentId = useCurrent((s) => s.weekId);
  const ahead = useCurrent((s) => s.ahead);
  const needs = useMemo(() => planNeeds({ days: week.days, book: view.book, pantry: view.pantry, ticked: week.ticked }), [week.days, week.ticked, view.book, view.pantry]);
  /** What a day's dinner still needs, or null when there's nothing to say (no dinner, past, cooked, or not known yet). */
  const needOf = (c: Cell): string[] | null => {
    if (c.past || !c.day || !dinnerOf(c.day, view.book)?.ings.length) return null;
    const need = c.plan !== undefined ? needs[c.plan]! : [];
    if (c.plan !== undefined && !c.day.bought) return need;
    const shopped = confirmed[c.iso];
    const w = shopped && (shopped.weekId === currentId ? current : ahead.find((x) => x.weekId === shopped.weekId)?.week);
    if (!w || w.cooked?.[shopped.index]) return null;
    // Changed in the plan being made: only what that plan has to buy.
    if (shopped.day.meal !== c.day.meal) return need;
    return [...new Set([...need, ...shoppedNeeds(w, shopped.index, c.day, view.book)])];
  };

  // Shopped only when everything's in (agreed).
  const days: { c: Cell; need: string[] | null }[] = cells.map((c) => {
    const need = needOf(c);
    return { need, c: c.status === 'confirmed' && need?.length ? { ...c, status: shoppedStatus(c.day!, need, view.book) } : c };
  });
  const keys = (['confirmed', 'part', 'swapped', 'planned'] as const).filter((k) => k === 'confirmed' || k === 'planned' || days.some((d) => d.c.status === k));

  const tap = (c: Cell) => {
    if (c.past) return;
    if (c.plan !== undefined) return openPicker(c.plan);
    if (c.confirmed) return useCalendar.getState().openPicker(c.confirmed);
    void planDate(c.iso);
  };

  // Dinners on days an earlier plan was shopped for can need a shop too.
  const items = useShopRows(p).length;
  const planned = planAction({ ...view.progress, step: 1 });
  const action = items && (view.progress.dinners || needsShop) ? { label: `Next: shop · ${plural(items, 'item', 'items')}`, disabled: false } : planned;

  return (
    <>
      <Screen
        header={<Header eyebrow={guided ? stepLine(1) : 'Plan'} title="Plan your days" back={guided ? { label: 'Back to stock', onPress: () => router.navigate('/stock') } : undefined} />}
        actionBar={
          guided ? (
            <ActionBar
              primary={{
                ...action,
                onPress: () => {
                  next(1);
                  router.navigate('/shop');
                },
              }}
            />
          ) : undefined
        }
      >
        <View style={{ gap: 12 }}>
          {soon.ready ? <Text role="status" style={{ fontFamily: font.semibold, lineHeight: 21 }}>{toPlanLine(dayLabels(toPlan, today))}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <NavButton label="Previous week" disabled={offset <= -WEEKS_BACK} onPress={() => setOffset(offset - 1)} flip />
            <Text role="heading" aria-level={2} style={{ flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 16 }}>
              {offset === 0 ? 'This week' : offset === 1 ? 'Next week' : formatRange(monday, addDays(monday, 6))}
            </Text>
            <NavButton label="Next week" disabled={offset >= WEEKS_AHEAD} onPress={() => setOffset(offset + 1)} />
          </View>

          <View role="list" aria-label={`Week of ${formatShort(monday)}`} style={{ flexDirection: 'row', gap: 4 }}>
            {days.map(({ c }) => {
              const st = STATUS[c.status];
              return (
                <View role="listitem" key={c.iso} style={{ flex: 1, minWidth: 0 }}>
                  <Tap
                    disabled={c.past}
                    // Short, as on a calendar: the list below says what each day has.
                    accessibilityLabel={`${FULLDAYS[weekdayIndex(c.date)]} ${formatShort(c.date)}${c.today ? ', today' : ''}, ${st ? st.label : 'nothing planned'}`}
                    onPress={() => tap(c)}
                    style={{
                      minHeight: 64,
                      borderRadius: 14,
                      borderWidth: 2,
                      borderColor: c.today ? colour.primary : 'transparent',
                      backgroundColor: c.past ? 'transparent' : colour.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      opacity: c.past ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: font.semibold, color: colour.muted }}>{DAYS[weekdayIndex(c.date)]}</Text>
                    <Text style={{ fontFamily: font.display, fontSize: 18 }}>{c.date.d}</Text>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st ? st.dot : 'transparent' }} />
                  </Tap>
                </View>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', gap: 14, justifyContent: 'center' }}>
            {keys.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STATUS[k]!.dot }} />
                <Text style={{ fontSize: 12, color: colour.muted }}>{STATUS[k]!.label}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ flex: 1, fontSize: 14, color: colour.muted, lineHeight: 20 }}>{planHint(cells.filter((c) => !c.past && c.day?.meal).length)}</Text>
            <Tap
              onPress={() => void loadUsual(cells.filter((c) => !c.past && !c.day?.meal).map((c) => c.iso))}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colour.surface, justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 13, fontFamily: font.semibold }}>Load usual</Text>
            </Tap>
          </View>

          {unusedShown ? (
            <View role="status" style={{ backgroundColor: colour.amberTint, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
              <Text style={{ fontSize: 14, color: colour.amberText, lineHeight: 20 }}>{unusedLine(view.unused, cat)}</Text>
            </View>
          ) : null}

          <View role="list" aria-label="Dinners" style={{ backgroundColor: colour.surface, borderRadius: radius.card, overflow: 'hidden' }}>
            {days.map(({ c, need }, i) => (
              <DayRow key={c.iso} here={c.iso === showing} first={i === 0} c={c} p={p} need={need} onPress={() => tap(c)} onServes={(dir) => c.plan !== undefined && serves(c.plan, dir)} />
            ))}
          </View>

          <DinnerIdeas />

          <View style={{ gap: 8, marginTop: 8 }}>
            <Eyebrow size={13} role="heading" aria-level={2}>Household items</Eyebrow>
            <Text style={{ fontSize: 13, color: colour.muted }}>Ticked ones go on the shop.</Text>
            <View style={{ backgroundColor: colour.surface, borderRadius: 16, overflow: 'hidden' }}>
              {regulars.map((r, i) => {
                const on = !!week.regularsOn[r.k];
                return (
                  <Tap
                    key={r.k}
                    checked={on}
                    onPress={() => toggleRegular(r.k)}
                    style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider, backgroundColor: colour.surface }}
                  >
                    <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? colour.success : colour.checkboxBorder, backgroundColor: on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <TickIcon color={colour.surface} /> : null}
                    </View>
                    <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium }}>{r.label}</Text>
                    <Text style={{ fontSize: 13, color: colour.muted }}>{r.packLabel}</Text>
                  </Tap>
                );
              })}
            </View>
          </View>
        </View>
      </Screen>
      <MealPicker p={p} />
      <ConfirmedPicker p={p} />
    </>
  );
}

function NavButton({ label, onPress, disabled, flip }: { label: string; onPress: () => void; disabled: boolean; flip?: boolean }) {
  return (
    <Tap
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ width: minTarget, height: minTarget, borderRadius: 22, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      {flip ? <BackIcon color={colour.ink} /> : <ChevronIcon color={colour.ink} />}
    </Tap>
  );
}

function DayRow({ c, p, need, here, first, onPress, onServes }: { c: Cell; /** Opened from Home. */ here: boolean; first: boolean; p: PlanView; need: string[] | null; onPress: () => void; onServes: (dir: 1 | -1) => void }) {
  const { view, cat } = p;
  const d = c.day;
  const m = d ? dinnerOf(d, view.book) : null;
  const empty = !d?.meal;
  const name = d ? dayName(d, view.book) : 'Nothing planned';
  const inPlan = c.plan !== undefined;
  const sub = c.past && empty ? '' : d && inPlan ? planDaySub(d, view.book) : d?.meal ? (m ? `${m.time} · for ${d.serves}` : 'Nothing to buy') : 'Tap to add a dinner';
  const ready = need ? readyLine(need, cat) : null;
  // Said only while something's missing: otherwise it's all in.
  const home = m && inPlan && !d?.bought && need?.length ? fromHome(m, view.pantry, cat) : [];
  const freed = d && inPlan && d.bought && !isKept(d) ? freedLine(d, view.book, cat) : null;
  const st = STATUS[c.status];
  const wd = weekdayIndex(c.date);
  return (
    <View role="listitem" style={{ paddingVertical: 8, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: first ? 0 : 1, borderTopColor: colour.divider, backgroundColor: here ? colour.amberTint : undefined }}>
      <View style={{ width: 40, alignItems: 'center' }}>
        <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.muted }}>{DAYS[wd]}</Text>
        <Text style={{ fontFamily: font.display, fontSize: 22 }}>{c.date.d}</Text>
      </View>
      <Tap
        disabled={c.past}
        // The day, then what the row shows (so voice control can use it, WCAG 2.5.3), then what a tap does.
        accessibilityLabel={`${FULLDAYS[wd]} ${formatShort(c.date)}: ${name}${sub ? `, ${sub}` : ''}${st ? `, ${st.label}` : ''}${home.length ? `, Uses ${listJoin(home)} from home` : ''}${ready ? `, ${ready}` : ''}${freed ? `, ${freed}` : ''}${c.past ? '' : empty ? '' : '. Change'}`}
        onPress={onPress}
        style={{ flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ fontFamily: empty ? font.body : font.semibold, color: empty || c.past ? colour.muted : colour.ink, lineHeight: 21 }}>{name}</Text>
          {st || sub ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
              {st ? <Text style={{ fontSize: 13, fontFamily: font.medium, color: st.fg }}>{st.label}</Text> : null}
              {sub ? <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text> : null}
            </View>
          ) : null}
          {home.length ? <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.successText }}>{`Uses ${listJoin(home)} from home`}</Text> : null}
          {ready ? <Text style={{ fontSize: 13, fontFamily: font.medium, color: need!.length ? colour.amberText : colour.successText }}>{ready}</Text> : null}
          {freed ? <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.amberText }}>{freed}</Text> : null}
        </View>
        {c.past ? null : <ChevronIcon size={16} color={colour.muted} />}
      </Tap>
      {m && inPlan && !c.past ? (
        <Stepper
          value={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 30, justifyContent: 'center' }}>
              <PersonIcon color={colour.ink} />
              <Text style={{ fontSize: 14, fontFamily: font.semibold }}>{d!.serves}</Text>
            </View>
          }
          label={`Cooking for ${plural(d!.serves, 'person', 'people')} on ${FULLDAYS[wd]} ${formatShort(c.date)}`}
          lessLabel="One fewer person"
          moreLabel="One more person"
          onLess={() => onServes(-1)}
          onMore={() => onServes(1)}
          lessDisabled={d!.serves <= MIN_SERVES}
          moreDisabled={d!.serves >= MAX_SERVES}
        />
      ) : null}
    </View>
  );
}

/** The picker for a confirmed day outside the plan being made. */
function ConfirmedPicker({ p }: { p: PlanView }) {
  const c = useCalendar((s) => s.picking);
  const { pick, closePicker } = useCalendar();
  const recipes = useRecipes((s) => s.recipes);
  const visible = !!c;
  const date = c ? fromISODate(c.date) : todayIn();
  const name = FULLDAYS[weekdayIndex(date)]!;
  const current = c?.day.meal ?? null;
  const pantry = useHouseFood();
  const { days } = useUpcoming(ALL_DAYS);
  const at = days.find((d) => d.iso === c?.date);
  return (
    <MealPickerSheet
      visible={visible}
      title={`${name} ${formatShort(date)}`}
      dayName={name}
      current={current}
      suggested={(query) => stockMatches({ recipes, cat: p.cat, book: recipeBook(recipes), pantry, days: p.week.days, day: -1, current, query })}
      options={(query) => pickerOptions({ recipes, cat: p.cat, mode: 'tonight', current, query })}
      onSwap={() => {
        closePicker();
        if (at) useMove.getState().swap(at);
      }}
      onPick={(meal) => (useMove.getState().warn(at, meal) ? closePicker() : void pick(meal))}
      onAddNew={() => {
        closePicker();
        useRecipes.getState().openAdd();
        router.navigate('/recipes');
      }}
      onClose={closePicker}
    />
  );
}
