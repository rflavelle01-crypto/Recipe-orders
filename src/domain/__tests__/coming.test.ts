import { aheadNeeds, changedToast, comingUp, isSwapped, isSwappedInPlan, recipeBook, shopProgress, shopRows, swapDay, type Day, type ListItem, type ShopNeed } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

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

describe('Swapped (milestone 15)', () => {
  test('a changed confirmed day remembers its first dinner; changing back clears the label', () => {
    const once = swapDay(meal('a'), meal('b'));
    expect(once).toEqual({ meal: 'b', serves: 2, was: 'a' });
    expect(isSwapped(once)).toBe(true);
    expect(swapDay(once, meal('c')).was).toBe('a');
    expect(isSwapped(swapDay(once, meal('a')))).toBe(false);
    expect(isSwappedInPlan({ ...meal('b'), bought: { meal: 'a', serves: 2 } })).toBe(true);
  });

  test('filling an empty day is not a swap, nor after emptying it again', () => {
    const filled = swapDay(empty, meal('a'));
    expect(isSwapped(filled)).toBe(false);
    expect(isSwapped(swapDay(swapDay(filled, empty), meal('b')))).toBe(false);
  });

  test('the message says Swapped and what to buy', () => {
    expect(changedToast('Tuesday', meal('a'), meal('b'), 'Chorizo pasta', 2)).toBe('Swapped: Tuesday is now Chorizo pasta · 2 to buy');
    expect(changedToast('Tuesday', meal('a'), meal('none'), null, 0)).toBe('Swapped: Tuesday, no meal needed');
    expect(changedToast('Tuesday', empty, meal('b'), 'Chorizo pasta', 0)).toBe('Tuesday: Chorizo pasta');
  });
});

describe('One shop (milestone 15)', () => {
  const need = (k: string, on = false, weekId = 'w1'): ShopNeed => ({ weekId, k, name: CAT[k]!.label, packLabel: CAT[k]!.packLabel, on, forDays: ['Thu'], sub: 'For Thu' });
  const penne: ListItem = { key: 'penne', kind: 'ingredient', aisle: CAT.penne!.aisle, name: 'Penne', packs: 1, packLabel: CAT.penne!.packLabel, sub: 'Need 200g' };

  test('this week’s needs join the plan’s list; an ingredient in both is one row, got when both are', () => {
    const rows = shopRows([penne], { penne: true }, [need('penne'), need('halloumi', true)], CAT);
    expect(rows.map((r) => [r.key, r.packs, r.on, r.plan, r.needs.length])).toEqual([
      ['penne', 2, false, true, 1],
      ['halloumi', 1, true, false, 1],
    ]);
    expect(rows[0]!.sub).toBe('Need 200g · For Thu');
    expect(shopProgress(rows).label).toBe('1 of 2 got');
  });

  test('“Buy later” items carried to the next plan are the same pack, not another', () => {
    const [row] = shopRows([{ ...penne, sub: 'carried over' }], {}, [need('penne')], CAT, (k) => k === 'penne');
    expect(row).toMatchObject({ packs: 1, sub: 'For Thu', on: false });
  });

  test('two plans needing one ingredient: one row, a pack each, got when both are', () => {
    const rows = shopRows([], {}, [need('penne', true), need('penne', false, 'w2')], CAT);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ packs: 2, on: false });
  });
});

describe('Shopping ahead (milestone 16)', () => {
  const book = recipeBook(MEALS);
  const plan = (weekId: string, weekStart: string, dinner: string, missed: string[]) => ({ weekId, weekStart, week: { days: [meal(dinner)], missed, topped: {} } });

  test('plans that start after today only, with the date', () => {
    const needs = aheadNeeds([plan('now', '2026-12-15', 'thai', ['coconut']), plan('later', '2026-12-22', 'thai', ['coconut'])], today, book, CAT);
    expect(needs.map((n) => [n.weekId, n.k, n.sub])).toEqual([['later', 'coconut', 'For Tue 22 Dec']]);
  });

  test('a dinner replaced by a plan finished later needs nothing; the same dinner still does', () => {
    const first = plan('a', '2026-12-22', 'thai', ['coconut']);
    expect(aheadNeeds([first, plan('b', '2026-12-22', 'bolognese', [])], today, book, CAT)).toEqual([]);
    expect(aheadNeeds([first, plan('b', '2026-12-22', 'thai', [])], today, book, CAT)).toHaveLength(1);
  });
});
