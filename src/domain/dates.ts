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
