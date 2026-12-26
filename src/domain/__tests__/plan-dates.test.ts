/** Milestone 10: plans on any dates, days already shopped, and changing a shopped day. */
import {
  changeDay,
  dayFreed,
  dayNeeds,
  dayShort,
  daysBetween,
  derivePlanWeek,
  emptyDays,
  formatDay,
  freedLine,
  freedStock,
  fromISODate,
  gapList,
  isKept,
  leftoverStock,
  newPlanWeek,
  planDates,
  rangeLabel,
  recipeBook,
  setDay,
  shoppingList,
  topUpList,
  weekUse,
  type Day,
} from '..';
import { CAT, MEALS, REGULARS } from '../seed/prototype';

const book = recipeBook(MEALS);
const shopped = (meal: string, serves = 2): Day => ({ meal, serves, bought: { meal, serves } });
const changed = (meal: string, was: string): Day => ({ meal, serves: 2, bought: { meal: was, serves: 2 } });
const list = (days: Day[]) => shoppingList({ days, book, cat: CAT, pantry: {}, carry: [], regulars: REGULARS, regularsOn: {} });

describe('plan dates', () => {
  const mon = fromISODate('2027-01-11');

  test('a plan is a run of days from its first date, across months', () => {
    expect(planDates(fromISODate('2027-01-30'), 3).map(formatDay)).toEqual(['Sat 30 Jan', 'Sun 31 Jan', 'Mon 1 Feb']);
    expect(daysBetween(mon, fromISODate('2027-02-01'))).toBe(21);
  });

  test('short day labels add the date once a plan runs over a week', () => {
    expect(dayShort(mon, 1, 7)).toBe('Tue');
    expect(dayShort(mon, 8, 14)).toBe('Tue 19');
  });

  test('range labels', () => {
    expect(rangeLabel(mon, 7)).toBe('11–17 Jan · 7 days');
    expect(rangeLabel(fromISODate('2027-01-28'), 21)).toBe('28 Jan–17 Feb · 21 days');
    expect(rangeLabel(mon, 1)).toBe('11 Jan · 1 day');
  });

  test('a new plan has as many empty days as asked', () => {
    expect(emptyDays(3)).toHaveLength(3);
    expect(newPlanWeek([], [], REGULARS, 12).days).toHaveLength(12);
  });

  test('top-up and recipe tags use the plan’s labels', () => {
    const days = [shopped('fajitas'), { meal: 'thai', serves: 2 }];
    const labels = ['Sat', 'Sun'];
    expect(weekUse(days, book, labels)).toEqual({ fajitas: ['Sat'], thai: ['Sun'] });
    const top = topUpList({ days, book, cat: CAT, missed: ['coconut'], topped: {}, today: 0, labels });
    expect(top[0]!.sub).toBe('For Sun');
  });
});

describe('days already shopped by an earlier plan', () => {
  test('kept as bought: needs nothing, frees nothing, adds nothing to the list', () => {
    const d = shopped('fajitas');
    expect(isKept(d)).toBe(true);
    expect(dayNeeds(d, book).size).toBe(0);
    expect(dayFreed(d, book).size).toBe(0);
    expect(freedLine(d, book, CAT)).toBeNull();
    expect(list([d]).filter((i) => i.kind === 'ingredient')).toEqual([]);
  });

  test('changed: only buys what the new dinner needs beyond what was bought', () => {
    const d = changed('halloumi', 'fajitas');
    expect(isKept(d)).toBe(false);
    expect(Object.fromEntries(dayNeeds(d, book))).toEqual({ halloumi: 225, spinach: 50 });
    expect(list([d]).filter((i) => i.kind === 'ingredient').map((i) => i.key)).toEqual(['halloumi', 'spinach']);
  });

  test('changed: flags what was bought and is no longer used', () => {
    const d = changed('halloumi', 'fajitas');
    expect(Object.fromEntries(dayFreed(d, book))).toEqual({ chicken: 400, pepper: 1, onion: 1, tortillas: 2, sourcream: 150 });
    expect(freedLine(d, book, CAT)).toMatch(/^Bought, now not used: chicken/);
  });

  test('more people on a shopped day buys only the extra; fewer frees the rest', () => {
    const more: Day = { meal: 'fajitas', serves: 4, bought: { meal: 'fajitas', serves: 2 } };
    expect(dayNeeds(more, book).get('chicken')).toBe(400);
    expect(freedLine(more, book, CAT)).toBeNull();
    const fewer: Day = { meal: 'fajitas', serves: 1, bought: { meal: 'fajitas', serves: 2 } };
    expect(dayFreed(fewer, book).get('chicken')).toBe(200);
    expect(dayNeeds(fewer, book).size).toBe(0);
  });

  test('a day never shopped never warns', () => {
    expect(freedLine({ meal: 'halloumi', serves: 2 }, book, CAT)).toBeNull();
  });

  test('setting a day keeps what was bought for it', () => {
    const days = setDay([shopped('fajitas')], 0, { meal: 'thai', serves: 2 });
    expect(days[0]).toEqual({ meal: 'thai', serves: 2, bought: { meal: 'fajitas', serves: 2 } });
  });

  test('what a changed day frees counts as at home for the rest of the plan', () => {
    const days = [changed('halloumi', 'fajitas'), { meal: 'thai', serves: 2 }];
    expect(freedStock(days, book).chicken).toBe(400);
    const w = { ...newPlanWeek([], [], REGULARS, 2), days, regularsOn: {} };
    const v = derivePlanWeek(w, { cat: CAT, recipes: MEALS, regulars: REGULARS });
    expect(v.pantry.chicken).toBe(400);
    // Thai curry needs 350g chicken: covered by what Monday freed.
    expect(v.list.some((i) => i.key === 'chicken')).toBe(false);
  });

  test('ingredients a shopped day already had are never gaps', () => {
    const days = [changed('halloumi', 'fajitas')];
    // Peppers weren't got in this shop, but the halloumi wraps' pepper was bought for the fajitas.
    expect(gapList(days, book, new Set(['pepper', 'spinach']), {})).toEqual([{ day: 0, recipe: book.halloumi, missing: ['spinach'] }]);
  });

  test('leftovers count what a changed day freed, and nothing from a kept day', () => {
    const days = [changed('halloumi', 'fajitas'), shopped('thai')];
    const rows = leftoverStock({ days, book, cat: CAT, pantry: freedStock(days, book), bought: { halloumi: 225, spinach: 100 } });
    const byKey = Object.fromEntries(rows.map((r) => [r.k, r.q]));
    expect(byKey).toMatchObject({ chicken: 400, tortillas: 2, spinach: 50 });
    expect(byKey.halloumi).toBeUndefined();
  });
});

describe('changing a day of a finished plan', () => {
  const base = { book, cat: CAT, stock: [{ k: 'halloumi', q: 100, note: 'Left after Halloumi wraps' }], answers: {} };

  test('the old dinner’s food goes to the next stock take; the new dinner takes from it, then tops up', () => {
    const r = changeDay({ ...base, before: { meal: 'fajitas', serves: 2 }, after: { meal: 'halloumi', serves: 2 } });
    expect(r.stock).toEqual([
      { k: 'chicken', q: 400, note: 'Not used: Chicken fajitas' },
      { k: 'pepper', q: 1, note: 'Not used: Chicken fajitas' },
      { k: 'onion', q: 1, note: 'Not used: Chicken fajitas' },
      { k: 'tortillas', q: 2, note: 'Not used: Chicken fajitas' },
      { k: 'sourcream', q: 150, note: 'Not used: Chicken fajitas' },
      { k: 'halloumi', q: -100, note: '' },
    ]);
    expect(r.topUp).toEqual(['halloumi', 'spinach']);
  });

  test('stock marked Gone isn’t counted', () => {
    const r = changeDay({ ...base, answers: { halloumi: 'gone' }, before: { meal: null, serves: 2 }, after: { meal: 'halloumi', serves: 2 } });
    expect(r.stock).toEqual([]);
    expect(r.topUp).toEqual(['halloumi', 'pepper', 'tortillas', 'spinach', 'lime']);
  });

  test('to “No meal needed”: everything goes to stock, nothing to buy', () => {
    const r = changeDay({ ...base, before: { meal: 'halloumi', serves: 2 }, after: { meal: 'none', serves: 2 } });
    expect(r.topUp).toEqual([]);
    expect(r.stock.map((s) => s.k)).toEqual(['halloumi', 'pepper', 'tortillas', 'spinach', 'lime']);
  });
});
