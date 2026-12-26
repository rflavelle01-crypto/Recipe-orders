import { useEffect } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import {
  addDays,
  DAYS,
  daysBetween,
  dayName,
  dinnerOf,
  formatDay,
  formatShort,
  freedLine,
  fromHome,
  FULLDAYS,
  isKept,
  listJoin,
  MAX_PLAN_DAYS,
  MIN_PLAN_DAYS,
  MAX_SERVES,
  MIN_SERVES,
  NO_MEAL,
  planDaySub,
  planHint,
  plural,
  showUnused,
  todayIn,
  toISODate,
  unusedLine,
  weekdayIndex,
} from '@/domain';
import { MAX_START_AHEAD, usePlan } from '@/plan/store';
import { BagIcon, ChevronIcon, PersonIcon, TickIcon } from '@/ui/icons';
import { Stepper } from '@/ui/Stepper';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

const DASHED = '#A9AFA9';
const BAG = '#6B4A06';

/** The plan's dates, at the top of the Days step: from which day, for how many days. */
function DatesCard({ p }: { p: PlanView }) {
  const setDates = usePlan((s) => s.setDates);
  const dating = usePlan((s) => s.dating);
  const start = p.dates[0]!;
  const count = p.dates.length;
  const ahead = daysBetween(todayIn(), start);
  const iso = (n: number) => toISODate(addDays(todayIn(), n));
  return (
    <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 }}>
        <Text style={{ flex: 1, fontFamily: font.semibold }}>From</Text>
        <Stepper
          value={<Text style={{ fontSize: 15, fontFamily: font.semibold, minWidth: 92, textAlign: 'center' }}>{ahead === 0 ? 'Today' : formatDay(start)}</Text>}
          label={`Plan from ${ahead === 0 ? 'today' : formatDay(start)}`}
          lessLabel="A day earlier"
          moreLabel="A day later"
          onLess={() => void setDates(iso(ahead - 1), count)}
          onMore={() => void setDates(iso(ahead + 1), count)}
          lessDisabled={dating || ahead <= 0}
          moreDisabled={dating || ahead >= MAX_START_AHEAD}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderTopWidth: 1, borderTopColor: colour.divider }}>
        <Text style={{ flex: 1, fontFamily: font.semibold }}>For</Text>
        <Stepper
          value={<Text style={{ fontSize: 15, fontFamily: font.semibold, minWidth: 92, textAlign: 'center' }}>{plural(count, 'day', 'days')}</Text>}
          label={`Planning ${plural(count, 'day', 'days')}`}
          lessLabel="One day fewer"
          moreLabel="One day more"
          onLess={() => void setDates(iso(ahead), count - 1)}
          onMore={() => void setDates(iso(ahead), count + 1)}
          lessDisabled={dating || count <= MIN_PLAN_DAYS}
          moreDisabled={dating || count >= MAX_PLAN_DAYS}
        />
      </View>
    </View>
  );
}

/** Step 2: plan your days. */
export function WeekStep({ p }: { p: PlanView }) {
  const { openPicker, serves, loadUsual, toggleRegular } = usePlan();
  const { view, week, cat, dates, regulars } = p;
  const unusedShown = showUnused(view);
  const unusedCount = unusedShown ? view.unused.length : 0;

  useEffect(() => {
    if (unusedCount) track('unused_stock_warning_shown', { count: unusedCount });
  }, [unusedCount]);

  return (
    <View style={{ gap: 10 }}>
      <DatesCard p={p} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, fontSize: 14, color: colour.muted, lineHeight: 20 }}>{planHint(view.progress.planned)}</Text>
        <Tap
          onPress={loadUsual}
          style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colour.iconButtonBorder, backgroundColor: colour.surface, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, fontFamily: font.semibold }}>Load usual</Text>
        </Tap>
      </View>

      {unusedShown ? (
        <View role="status" style={{ backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 14, color: colour.amberText, lineHeight: 20 }}>{unusedLine(view.unused, cat)}</Text>
        </View>
      ) : null}

      <View role="list" aria-label="Dinners" style={{ gap: 8 }}>
        {week.days.map((d, i) => {
          const date = dates[i]!;
          const wd = weekdayIndex(date);
          const shopped = !!d.bought;
          const freed = shopped && !isKept(d) ? freedLine(d, view.book, cat) : null;
          const m = dinnerOf(d, view.book);
          const none = d.meal === NO_MEAL;
          const empty = !d.meal;
          const name = dayName(d, view.book);
          const home = m ? fromHome(m, view.pantry, cat) : [];
          const card = empty
            ? { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: DASHED }
            : none
              ? { backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder }
              : { backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border };
          return (
            <View role="listitem" key={i} style={[{ borderRadius: 16, paddingVertical: 8, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 10 }, card]}>
              <View style={{ width: 40, alignItems: 'center' }}>
                <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.muted, textTransform: 'uppercase' }}>{DAYS[wd]}</Text>
                <Text style={{ fontFamily: font.display, fontSize: 22 }}>{date.d}</Text>
              </View>
              <Tap
                // The day, then what the row shows (so voice control can use it, WCAG 2.5.3), then what a tap does.
                accessibilityLabel={`${FULLDAYS[wd]} ${formatShort(date)}: ${name}, ${planDaySub(d, view.book)}${shopped ? ', Shopped' : ''}${home.length ? `, Uses ${listJoin(home)} from home` : ''}${freed ? `, ${freed}` : ''}${empty ? '' : '. Change'}`}
                onPress={() => openPicker(i)}
                style={{ flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ flexShrink: 1, fontFamily: font.semibold, lineHeight: 19 }}>{name}</Text>
                    {shopped ? (
                      <Text style={{ fontSize: 11, fontFamily: font.bold, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: colour.infoTint, color: colour.infoText }}>Shopped</Text>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 13, color: colour.muted }}>{planDaySub(d, view.book)}</Text>
                  {freed ? <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.amberText }}>{freed}</Text> : null}
                  {home.length ? <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.successText }}>{`Uses ${listJoin(home)} from home`}</Text> : null}
                </View>
                <ChevronIcon size={16} color={colour.muted} />
              </Tap>
              {m ? (
                <Stepper
                  value={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 30, justifyContent: 'center' }}>
                      <PersonIcon color={colour.ink} />
                      <Text style={{ fontSize: 14, fontFamily: font.semibold }}>{d.serves}</Text>
                    </View>
                  }
                  label={`Cooking for ${plural(d.serves, 'person', 'people')} on ${FULLDAYS[wd]} ${formatShort(date)}`}
                  lessLabel="One fewer person"
                  moreLabel="One more person"
                  onLess={() => serves(i, -1)}
                  onMore={() => serves(i, 1)}
                  lessDisabled={d.serves <= MIN_SERVES}
                  moreDisabled={d.serves >= MAX_SERVES}
                />
              ) : null}
              {none ? (
                <View style={{ marginRight: 10 }}>
                  <BagIcon size={26} color={BAG} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={{ gap: 8, marginTop: 8 }}>
        <Eyebrow size={13} role="heading" aria-level={2}>Regulars</Eyebrow>
        <Text style={{ fontSize: 13, color: colour.muted }}>Ticked ones go on the shop.</Text>
        <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
          {regulars.map((r, i) => {
            const on = !!week.regularsOn[r.k];
            return (
              <Tap
                key={r.k}
                checked={on}
                onPress={() => toggleRegular(r.k)}
                style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider, backgroundColor: colour.surface }}
              >
                <View
                  style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? colour.success : colour.checkboxBorder, backgroundColor: on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}
                >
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
  );
}
