import { comingUp, type Day } from '@/domain';

const today = { y: 2026, m: 12, d: 15 };
const meal = (m: string): Day => ({ meal: m, serves: 2 });
const empty: Day = { meal: null, serves: 2 };

describe('Coming up (fix after milestone 14)', () => {
  test('this plan first, then other finished plans, then the plan being made; seven days after today', () => {
    const rows = comingUp({
      today,
      current: { weekStart: '2026-12-14', days: [meal('a'), meal('b'), meal('c'), empty] }, // to Thu 17
      confirmed: { '2026-12-18': { index: 0, day: meal('d') }, '2026-12-19': { index: 1, day: empty } },
      plan: { weekStart: '2026-12-19', days: [meal('x'), meal('e'), empty, meal('f'), meal('g')] }, // Sat 19 to Wed 23
    });
    expect(rows.map((r) => [r.iso, r.day.meal, r.status, r.source.kind])).toEqual([
      ['2026-12-16', 'c', 'confirmed', 'current'],
      ['2026-12-17', null, 'confirmed', 'current'],
      ['2026-12-18', 'd', 'confirmed', 'confirmed'],
      // An empty finished day gives way to the plan being made.
      ['2026-12-19', 'x', 'planned', 'plan'],
      ['2026-12-20', 'e', 'planned', 'plan'],
      ['2026-12-22', 'f', 'planned', 'plan'],
    ]);
  });

  test('nothing anywhere is nothing to show', () => {
    expect(comingUp({ today, current: null, confirmed: {}, plan: null })).toEqual([]);
  });
});
