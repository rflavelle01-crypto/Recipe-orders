import { addDays, formatLong, formatRange, formatShort, mondayOf, todayIn, toISODate, weekdayIndex } from '../dates';

describe('dates', () => {
  it('formats like the prototype', () => {
    expect(formatLong({ y: 2026, m: 11, d: 10 })).toBe('Tuesday 10 Nov');
    expect(formatShort({ y: 2026, m: 11, d: 16 })).toBe('16 Nov');
    expect(formatRange({ y: 2026, m: 11, d: 16 }, { y: 2026, m: 11, d: 22 })).toBe('16–22 Nov');
    expect(formatRange({ y: 2026, m: 11, d: 30 }, { y: 2026, m: 12, d: 6 })).toBe('30 Nov–6 Dec');
  });

  it('runs weeks Monday to Sunday', () => {
    expect(weekdayIndex({ y: 2026, m: 11, d: 9 })).toBe(0);
    expect(weekdayIndex({ y: 2026, m: 11, d: 15 })).toBe(6);
    expect(mondayOf({ y: 2026, m: 11, d: 15 })).toEqual({ y: 2026, m: 11, d: 9 });
    expect(mondayOf({ y: 2026, m: 11, d: 16 })).toEqual({ y: 2026, m: 11, d: 16 });
    expect(addDays({ y: 2026, m: 12, d: 28 }, 7)).toEqual({ y: 2027, m: 1, d: 4 });
    expect(toISODate({ y: 2026, m: 3, d: 2 })).toBe('2026-03-02');
  });

  it('takes today from the household timezone, not UTC', () => {
    // 23:30 UTC on Sun 31 May 2026 is already Monday 1 June in London (BST).
    const now = new Date(Date.UTC(2026, 4, 31, 23, 30));
    expect(todayIn('Europe/London', now)).toEqual({ y: 2026, m: 6, d: 1 });
    expect(todayIn('UTC', now)).toEqual({ y: 2026, m: 5, d: 31 });
  });
});
