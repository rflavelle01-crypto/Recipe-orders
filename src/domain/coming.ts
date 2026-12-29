/**
 * Home's "Coming up" (agreed fix after milestone 14): the next days from every plan, not just the
 * one you're living in. A day of the current plan or another finished plan is Confirmed; a day of
 * the plan being made, with a dinner chosen, is Planned. A confirmed day since changed is Swapped,
 * and one set back to not decided has no tag.
 */
import { addDays, daysBetween, fromISODate, toISODate, type CalDate } from './dates';
import type { Day } from './types';
import { isSwapped, isSwappedInPlan } from './week';

export type ComingSource = { kind: 'current'; index: number } | { kind: 'confirmed'; index: number } | { kind: 'plan'; index: number };

export type ComingDay = { date: CalDate; iso: string; day: Day; status: 'confirmed' | 'swapped' | 'planned' | 'none'; source: ComingSource };

export type ComingInput = {
  /** Today. */
  today: CalDate;
  /** The finished plan covering today, if any. */
  current: { weekStart: string; days: readonly Day[] } | null;
  /** Days of finished plans by ISO date (the Plan calendar's). */
  confirmed: Readonly<Record<string, { index: number; day: Day }>>;
  /** The plan being made. */
  plan: { weekStart: string; days: readonly Day[] } | null;
  /** How many days after today. */
  count?: number;
};

export function comingUp({ today, current, confirmed, plan, count = 7 }: ComingInput): ComingDay[] {
  const out: ComingDay[] = [];
  const indexIn = (p: { weekStart: string; days: readonly Day[] } | null, date: CalDate) => {
    if (!p?.weekStart) return -1;
    const i = daysBetween(fromISODate(p.weekStart), date);
    return i >= 0 && i < p.days.length ? i : -1;
  };
  for (let n = 1; n <= count; n++) {
    const date = addDays(today, n);
    const iso = toISODate(date);
    const ci = indexIn(current, date);
    if (ci >= 0) {
      out.push({ date, iso, day: current!.days[ci]!, status: !current!.days[ci]!.meal ? 'none' : isSwapped(current!.days[ci]!) ? 'swapped' : 'confirmed', source: { kind: 'current', index: ci } });
      continue;
    }
    const c = confirmed[iso];
    if (c && c.day.meal) {
      out.push({ date, iso, day: c.day, status: isSwapped(c.day) ? 'swapped' : 'confirmed', source: { kind: 'confirmed', index: c.index } });
      continue;
    }
    const pi = indexIn(plan, date);
    const d = pi >= 0 ? plan!.days[pi]! : null;
    if (d?.meal) out.push({ date, iso, day: d, status: isSwappedInPlan(d) ? 'swapped' : d.bought ? 'confirmed' : 'planned', source: { kind: 'plan', index: pi } });
  }
  return out;
}
