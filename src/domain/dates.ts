/** Calendar helpers. Weeks run Monday to Sunday; "today" is in the household's timezone. */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const FULLDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export const DEFAULT_TIMEZONE = 'Europe/London';

/** A calendar date with no time or zone. Months are 1–12. */
export type CalDate = { y: number; m: number; d: number };

/** Today's calendar date in `timeZone`. */
export function todayIn(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): CalDate {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

const toUTC = (c: CalDate) => new Date(Date.UTC(c.y, c.m - 1, c.d));
const fromUTC = (t: Date): CalDate => ({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });

export function addDays(c: CalDate, n: number): CalDate {
  const t = toUTC(c);
  t.setUTCDate(t.getUTCDate() + n);
  return fromUTC(t);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(c: CalDate): number {
  return (toUTC(c).getUTCDay() + 6) % 7;
}

export function mondayOf(c: CalDate): CalDate {
  return addDays(c, -weekdayIndex(c));
}

/** "Tuesday 10 Nov" */
export function formatLong(c: CalDate): string {
  return `${FULLDAYS[weekdayIndex(c)]} ${c.d} ${MONTHS[c.m - 1]}`;
}

/** "16 Nov" */
export function formatShort(c: CalDate): string {
  return `${c.d} ${MONTHS[c.m - 1]}`;
}

/** "16–22 Nov", or "30 Nov–6 Dec" across months. */
export function formatRange(start: CalDate, end: CalDate): string {
  return `${start.d}${start.m !== end.m ? ` ${MONTHS[start.m - 1]}` : ''}–${end.d} ${MONTHS[end.m - 1]}`;
}

/** ISO date string, as stored in Postgres. */
export function toISODate(c: CalDate): string {
  return `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}`;
}

/** Parses an ISO date ("2026-01-12"). */
export function fromISODate(s: string): CalDate {
  const [y, m, d] = s.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** Whole days from `a` to `b` (negative if `b` is earlier). */
export function daysBetween(a: CalDate, b: CalDate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

export function compareDates(a: CalDate, b: CalDate): number {
  return daysBetween(b, a);
}

/** The dates of a plan: `count` days from `start`. */
export function planDates(start: CalDate, count: number): CalDate[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/**
 * A day's short label in a plan: "Tue", or "Tue 13" when the plan runs over a week, so the same
 * weekday twice is told apart.
 */
export function dayShort(start: CalDate, index: number, count: number): string {
  const c = addDays(start, index);
  return count > 7 ? `${DAYS[weekdayIndex(c)]} ${c.d}` : DAYS[weekdayIndex(c)]!;
}

/** "Tue 13 Jan" */
export function formatDay(c: CalDate): string {
  return `${DAYS[weekdayIndex(c)]} ${c.d} ${MONTHS[c.m - 1]}`;
}

/** A plan's dates: "12–18 Jan · 7 days". */
export function rangeLabel(start: CalDate, count: number): string {
  const end = addDays(start, count - 1);
  return `${count === 1 ? formatShort(start) : formatRange(start, end)} · ${count} ${count === 1 ? 'day' : 'days'}`;
}
