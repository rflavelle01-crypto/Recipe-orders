import { useEffect } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import {
  DAYS,
  dayName,
  dinnerOf,
  fromHome,
  FULLDAYS,
  listJoin,
  MAX_SERVES,
  MIN_SERVES,
  NO_MEAL,
  planDaySub,
  planHint,
  plural,
  showUnused,
  unusedLine,
} from '@/domain';
import { usePlan } from '@/plan/store';
import { BagIcon, ChevronIcon, PersonIcon, TickIcon } from '@/ui/icons';
import { Stepper } from '@/ui/Stepper';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import type { PlanView } from './usePlanView';

const DASHED = '#A9AFA9';
const BAG = '#6B4A06';

/** Step 2: plan the week. */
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, fontSize: 14, color: colour.muted, lineHeight: 20 }}>{planHint(view.progress.planned)}</Text>
        <Tap
          onPress={loadUsual}
          style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colour.iconButtonBorder, backgroundColor: colour.surface, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, fontFamily: font.semibold }}>Load usual week</Text>
        </Tap>
      </View>

      {unusedShown ? (
        <View role="status" style={{ backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 14, color: colour.amberText, lineHeight: 20 }}>{unusedLine(view.unused, cat)}</Text>
        </View>
      ) : null}

      <View role="list" aria-label="Dinners this week" style={{ gap: 8 }}>
        {week.days.map((d, i) => {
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
                <Text style={{ fontSize: 12, fontFamily: font.semibold, color: colour.muted, textTransform: 'uppercase' }}>{DAYS[i]}</Text>
                <Text style={{ fontFamily: font.display, fontSize: 22 }}>{dates[i]!.d}</Text>
              </View>
              <Tap
                // The day, then what the row shows (so voice control can use it, WCAG 2.5.3), then what a tap does.
                accessibilityLabel={`${FULLDAYS[i]}: ${name}, ${planDaySub(d, view.book)}${home.length ? `, Uses ${listJoin(home)} from home` : ''}${empty ? '' : '. Change'}`}
                onPress={() => openPicker(i)}
                style={{ flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ fontFamily: font.semibold, lineHeight: 19 }}>{name}</Text>
                  <Text style={{ fontSize: 13, color: colour.muted }}>{planDaySub(d, view.book)}</Text>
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
                  label={`Cooking for ${plural(d.serves, 'person', 'people')} on ${FULLDAYS[i]}`}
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
        <Text style={{ fontSize: 13, color: colour.muted }}>Everyday things. Ticked ones go on this week’s shop.</Text>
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
