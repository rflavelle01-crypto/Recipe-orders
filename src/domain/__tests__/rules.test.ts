/** Spec section 6, rule by rule, with the prototype's numbers. */
import {
  addStockItem,
  answer,
  byAisle,
  defaultServes,
  formatQty,
  goToStep,
  listJoin,
  missingKeys,
  nice,
  notBought,
  offerNoMeal,
  packsFor,
  planAction,
  planAhead,
  pickerOptions,
  plural,
  recipeBook,
  regularsDefault,
  scaledQty,
  searchRecipes,
  setDay,
  shoppingList,
  shortName,
  startingQty,
  stepFor,
  stepSegments,
  stepQty,
  stepServes,
  stockSummary,
  tonight,
  tonightLink,
  tonightName,
  toggleTopped,
  topUpList,
  unusedStock,
  weekDemand,
  weekProgress,
  type Day,
} from '..';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '../seed/prototype';

const book = recipeBook(MEALS);
const allHave = Object.fromEntries(LEFTOVERS.map((l) => [l.k, 'have' as const]));
const pantryAllHave = Object.fromEntries(LEFTOVERS.map((l) => [l.k, l.q]));
const list = (over: Partial<Parameters<typeof shoppingList>[0]> = {}) =>
  shoppingList({ days: USUAL, book, cat: CAT, pantry: {}, carry: [], regulars: REGULARS, regularsOn: regularsDefault(REGULARS), ...over });

describe('formatting', () => {
  test.each([
    [350, 'g', '350g'],
    [349.6, 'g', '350g'],
    [999, 'g', '999g'],
    [1000, 'g', '1kg'],
    [1100, 'g', '1.1kg'],
    [1250, 'g', '1.3kg'],
    [1500, 'g', '1½kg'],
    [0.5, 'jars', '½ jar'],
    [1, 'tins', '1 tin'],
    [2, 'tins', '2 tins'],
    [1.5, 'fillets', '1½ fillets'],
    [3, 'cloves', '3 cloves'],
    [1, 'cloves', '1 clove'],
    [3, '', '3'],
    [0.5, '', '½'],
    [2.75, '', '2.8'],
  ] as const)('%s %s → %s', (q, unit, out) => {
    expect(formatQty(q, unit)).toBe(out);
  });

  test('nice rounds to one decimal and shows halves as ½', () => {
    expect(nice(0.5)).toBe('½');
    expect(nice(2.5)).toBe('2½');
    expect(nice(2.46)).toBe('2½');
    expect(nice(2)).toBe('2');
    expect(nice(2.04)).toBe('2');
  });

  test('plural, listJoin and short names', () => {
    expect(plural(1, 'item', 'items')).toBe('1 item');
    expect(plural(0, 'item', 'items')).toBe('0 items');
    expect(listJoin([])).toBe('');
    expect(listJoin(['A'])).toBe('A');
    expect(listJoin(['A', 'B'])).toBe('A and B');
    expect(listJoin(['A', 'B', 'C'])).toBe('A, B and C');
    expect(shortName('Chicken thighs, boneless')).toBe('chicken thighs');
  });

  test('quantity steppers: 50g, ½ jar, else 1; never below one step', () => {
    expect(stepFor('g')).toBe(50);
    expect(stepFor('jars')).toBe(0.5);
    expect(stepFor('tins')).toBe(1);
    expect(stepQty(100, 'g', -1)).toBe(50);
    expect(stepQty(50, 'g', -1)).toBe(50);
    expect(stepQty(0.5, 'jars', 1)).toBe(1);
    expect(startingQty('g', 500)).toBe(200);
    expect(startingQty('g', 60)).toBe(60);
    expect(startingQty('tins', 1)).toBe(1);
  });
});

describe('scaling and serves', () => {
  test('amount = q × serves / base', () => {
    expect(scaledQty(500, 3, 4)).toBe(375); // shepherd's pie lamb for 3
    expect(scaledQty(400, 4, 2)).toBe(800); // fajitas chicken for 4
  });
  test('picking sets 4 for recipes that make 4 or more, else 2', () => {
    expect(defaultServes(book.shepherds!)).toBe(4);
    expect(defaultServes(book.thai!)).toBe(2);
    expect(defaultServes('none')).toBe(2);
  });
  test('serves stay between 1 and 8', () => {
    expect(stepServes(1, -1)).toBe(1);
    expect(stepServes(8, 1)).toBe(8);
    expect(stepServes(2, 1)).toBe(3);
  });
});

describe('weekly list', () => {
  test('the usual week with every leftover marked Have gives 22 items: 19 ingredients and 3 regulars', () => {
    const items = list({ pantry: pantryAllHave });
    expect(items).toHaveLength(22);
    expect(items.filter((i) => i.kind === 'ingredient')).toHaveLength(19);
    expect(items.filter((i) => i.kind === 'regular').map((i) => i.name)).toEqual(['Semi-skimmed milk', 'Wholemeal bread', 'Free-range eggs']);
  });

  test('"No meal needed" and empty days add nothing', () => {
    const days: Day[] = [{ meal: 'none', serves: 2 }, { meal: null, serves: 2 }];
    expect(weekDemand(days, book).size).toBe(0);
    expect(list({ days, regularsOn: {} })).toEqual([]);
  });

  test('amounts add up across dinners, with the dinners that need them', () => {
    const d = weekDemand(USUAL, book).get('chicken')!;
    expect(d.q).toBe(400 + 350 + 300);
    expect(d.from).toEqual(['Chicken fajitas', 'Thai green curry', 'Chicken & chorizo pasta']);
  });

  test('Have is subtracted, then rounded up to whole packs, with the second line explaining why', () => {
    const chicken = list().find((i) => i.key === 'chicken')!;
    expect(chicken.packs).toBe(3); // 1050g in 500g packs
    expect(chicken.sub).toBe('Need 1.1kg · Chicken fajitas, Thai green curry +1');
    const penne = list({ pantry: { penne: 100 } }).find((i) => i.key === 'penne')!;
    expect(penne.sub).toBe('Need 200g · 100g at home · Chicken & chorizo pasta');
    expect(penne.packs).toBe(1);
  });

  test('an item fully covered by Have stays off the list', () => {
    expect(list({ pantry: { penne: 500 } }).some((i) => i.key === 'penne')).toBe(false);
  });

  test('packs round up, and a tiny float excess does not add a pack', () => {
    expect(packsFor(0, 500)).toBe(0);
    expect(packsFor(500, 500)).toBe(1);
    expect(packsFor(500.0000000001, 500)).toBe(1);
    expect(packsFor(501, 500)).toBe(2);
    expect(packsFor(1, 500)).toBe(1);
  });

  test('a carried-over item lands as one pack, unless it is at home', () => {
    const coconut = list({ days: [], carry: ['coconut'], regularsOn: {} });
    expect(coconut).toEqual([
      { key: 'coconut', kind: 'ingredient', aisle: 'Cupboard', name: 'Coconut milk', packs: 1, packLabel: '400ml tin', sub: 'carried over' },
    ]);
    expect(list({ days: [], carry: ['coconut'], pantry: { coconut: 1 }, regularsOn: {} })).toEqual([]);
  });

  test('a carried-over item already needed this week adds to that need', () => {
    const coconut = list({ carry: ['coconut'] }).find((i) => i.key === 'coconut')!;
    expect(coconut.packs).toBe(2);
    // Prototype behaviour, raised in the PR: the token amount tips 1 tin over 1, so the unit reads as plural.
    expect(coconut.sub).toBe('Need 1 tins · Thai green curry, carried over');
  });

  test('one of each regular that is on, in the Household items group, last', () => {
    const items = list({ regularsOn: { loo: true } });
    const groups = byAisle(items);
    expect(groups.map((g) => g.aisle)).toEqual(['Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard', 'Household items']);
    expect(groups.at(-1)!.items).toEqual([{ key: 'rg_loo', kind: 'regular', aisle: 'Household items', name: 'Toilet roll', packs: 1, packLabel: '9 pack', sub: 'Household item' }]);
  });
});

describe('stock take', () => {
  test('tapping an answer again clears it', () => {
    let a = answer({}, 'penne', 'have');
    expect(a.penne).toBe('have');
    a = answer(a, 'penne', 'gone');
    expect(a.penne).toBe('gone');
    expect(answer(a, 'penne', 'gone').penne).toBeUndefined();
  });

  test('an item added by hand is one pack and marked Have', () => {
    const r = addStockItem([], {}, 'halloumi', CAT);
    expect(r.extra).toEqual([{ k: 'halloumi', q: 225, note: 'Added by you' }]);
    expect(r.answers.halloumi).toBe('have');
  });

  test('Home stock line', () => {
    expect(stockSummary(LEFTOVERS, {})).toBe('5 items to check');
    expect(stockSummary(LEFTOVERS, { penne: 'have' })).toBe('1 item at home · 4 to check');
    expect(stockSummary(LEFTOVERS, allHave)).toBe('5 items at home');
    expect(stockSummary(LEFTOVERS, { penne: 'gone', chorizo: 'gone', spinach: 'gone', sourcream: 'gone', tortillas: 'gone' })).toBe('0 items to check');
  });

  test('unused stock: Have items no planned dinner uses', () => {
    const keys = LEFTOVERS.map((l) => l.k).concat('halloumi');
    const pantry = { ...pantryAllHave, halloumi: 225 };
    expect(unusedStock(keys, pantry, USUAL, book)).toEqual(['halloumi']);
    expect(unusedStock(keys, pantry, [], book)).toEqual(keys);
  });
});

describe('after the shop', () => {
  const items = list({ pantry: pantryAllHave });
  const tickedAllBut = (...keys: string[]) => Object.fromEntries(items.filter((i) => !keys.includes(i.key)).map((i) => [i.key, true]));

  test('missing: unticked ingredient rows; regulars never count', () => {
    const m = missingKeys(items, tickedAllBut('coconut', 'rg_milk'));
    expect([...m]).toEqual(['coconut']);
  });

  test('what the dinners go without: not household items, nor anything no dinner needs', () => {
    expect(notBought(USUAL, book, new Set(['coconut', 'halloumi', 'tortillas']))).toEqual(['tortillas', 'coconut']);
    expect(notBought(USUAL, book, new Set())).toEqual([]);
  });

  test('going to a step raises the furthest step reached, going back does not lower it', () => {
    expect(goToStep(0, 2)).toEqual({ step: 2, stepMax: 2 });
    expect(goToStep(2, 0)).toEqual({ step: 0, stepMax: 2 });
  });
});

test('Plan’s button counts dinners in finished plans too', () => {
  const p = { step: 1 as const, stepMax: 1 as const, anyAnswered: true, planned: 0, dinners: 0, open: 0, listCount: 0, ticked: 0 };
  expect(planAction(p)).toEqual({ label: 'Add a dinner first', disabled: true });
  expect(planAction({ ...p, anyDinner: true })).toEqual({ label: 'Done', disabled: false });
  expect(planAction({ ...p, anyDinner: true, listCount: 4 })).toEqual({ label: 'Next: shop · 4 items', disabled: false });
  // The plan being made still has its shop to finish, even with nothing to buy.
  expect(planAction({ ...p, dinners: 1, anyDinner: true })).toEqual({ label: 'Next: shop', disabled: false });
});

describe('Plan ahead', () => {
  const base = { stepMax: 0 as const, anyAnswered: false, dinners: 0, toPlan: ['Thu', 'Sat', 'Sun'], toBuy: false };
  const TO_PLAN = '3 days to plan: Thu, Sat, Sun';
  test.each([
    [{}, TO_PLAN, 'Check stock', 0],
    [{ anyAnswered: true }, TO_PLAN, 'Check stock', 0],
    [{ stepMax: 1 }, TO_PLAN, 'Plan 3 days', 1],
    // Days cleared after the shop started come back; what's to buy is the shopping message's job.
    [{ stepMax: 2, toPlan: ['today'], toBuy: true }, '1 day to plan: today', 'Plan 1 day', 1],
    [{ stepMax: 1, toPlan: [], toBuy: true }, 'Next 7 days planned', null, 2],
    [{ stepMax: 2, toPlan: [], dinners: 2 }, 'Everything’s in', 'Finish shop', 2],
    [{ toPlan: [] }, 'Next 7 days planned', null, 2],
  ] as const)('%j → %s', (over, sub, button, goTo) => {
    const n = planAhead({ ...base, ...over });
    expect([n.sub, n.button, n.goTo]).toEqual([sub, button, goTo]);
  });

  test('the bars: done, where you are, still to do', () => {
    expect(stepSegments({ state: 'progress', goTo: 1 }).map((x) => x.state)).toEqual(['done', 'current', 'todo']);
    expect(stepSegments({ state: 'none', goTo: 0 }).map((x) => x.state)).toEqual(['todo', 'todo', 'todo']);
    expect(stepSegments({ state: 'done', goTo: 2 }).map((x) => x.state)).toEqual(['done', 'done', 'done']);
  });

  test('a shop can be finished once something is ticked', () => {
    const shop = { step: 2 as const, stepMax: 2 as const, anyAnswered: true, planned: 3, dinners: 3, open: 0, listCount: 22, ticked: 0 };
    expect(planAction(shop)).toEqual({ label: 'Tick what you’ve got first', disabled: true });
    expect(planAction({ ...shop, ticked: 1 })).toEqual({ label: 'Finish shop · 21 not got', disabled: false });
    expect(planAction({ ...shop, ticked: 22 })).toEqual({ label: 'Finish shop', disabled: false });
    expect(planAction({ ...shop, listCount: 0 })).toEqual({ label: 'Finish shop', disabled: false });
  });
});

describe('current week', () => {
  const missed = ['coconut'];
  const cw = { days: USUAL, book, cat: CAT, missed, topped: {}, today: 1 };

  test('top-up: missed items still to be used from today on', () => {
    expect(topUpList(cw).map((t) => [t.name, t.sub])).toEqual([['Coconut milk', 'For tonight']]);
    expect(topUpList({ ...cw, today: 2 })).toEqual([]);
    expect(topUpList({ ...cw, missed: ['lime'], today: 1 })[0]!.sub).toBe('For tonight and Wed');
  });

  test('ticking a top-up item clears the Tonight flag, and ticking again restores it', () => {
    const topped = toggleTopped({}, 'coconut');
    expect(topUpList({ ...cw, topped })[0]!.sub).toBe('For tonight · got it');
    const t = tonight({ ...cw, topped });
    expect(t.kind === 'meal' && t.missing).toEqual([]);
    const t2 = tonight({ ...cw, topped: toggleTopped(topped, 'coconut') });
    expect(t2.kind === 'meal' && t2.missing).toEqual(['Coconut milk']);
  });

  test('items used and dinners cooked count days before today', () => {
    const p = weekProgress(USUAL, book, 1);
    expect(p.dinnersCooked).toEqual({ value: 1, total: 6, pct: 17 });
    // Only tortillas and soured cream are last used on Monday.
    expect(p.itemsUsed).toEqual({ value: 2, total: 23, pct: 9 });
  });

  test('Tonight scales to the day’s serves', () => {
    const t = tonight({ ...cw, days: [USUAL[0]!, { meal: 'thai', serves: 4 }], missed: [] });
    expect(t.kind === 'meal' && t.ingredients.map((i) => i.qty)).toEqual(['700g', '2 tins', '1 jar', '300g', '2', '2']);
  });

  test('Tonight with no meal needed, or nothing planned', () => {
    const none = tonight({ ...cw, days: [USUAL[0]!, { meal: 'none', serves: 2 }] });
    const empty = tonight({ ...cw, days: [USUAL[0]!, { meal: null, serves: 2 }] });
    expect([none.kind, tonightName(none), tonightLink(none)]).toEqual(['none', 'No meal needed', 'Set for tonight · Change']);
    expect([empty.kind, tonightName(empty), tonightLink(empty)]).toEqual(['empty', 'Nothing planned', 'Choose tonight’s dinner']);
    const meal = tonight(cw);
    expect(tonightLink(meal)).toBe('Ingredients and method');
  });
});

describe('picker', () => {
  test('hides the day’s current meal, and No meal needed when it is set', () => {
    const opts = pickerOptions({ recipes: MEALS, cat: CAT, mode: 'tonight', current: 'thai' });
    expect(opts.map((o) => o.id)).not.toContain('thai');
    expect(opts.map((o) => o.note)[0]).toBe('25 min');
    expect(offerNoMeal('none')).toBe(false);
    expect(offerNoMeal(null, 'meal')).toBe(true);
    expect(offerNoMeal(null, 'curry')).toBe(false);
  });

  test('search ignores case and spaces', () => {
    expect(pickerOptions({ recipes: MEALS, cat: CAT, mode: 'tonight', current: null, query: '  CHICKEN ' }).map((o) => o.name)).toEqual([
      'Chicken fajitas',
      'Chicken & chorizo pasta',
    ]);
  });

  test('plan mode puts recipes using the most unused stock first', () => {
    const opts = pickerOptions({ recipes: MEALS, cat: CAT, mode: 'plan', current: null, unused: new Set(['spinach', 'tortillas', 'halloumi']) });
    expect(opts[0]).toMatchObject({ name: 'Halloumi wraps', note: 'Uses halloumi, tortilla wraps and baby spinach from home', tone: 'good' });
    expect(opts[1]).toMatchObject({ name: 'Chicken fajitas', note: 'Uses tortilla wraps from home' });
  });

});

describe('edges', () => {
  test('recipe search, and setting one day', () => {
    expect(searchRecipes(MEALS, ' pie ').map((r) => r.name)).toEqual(["Shepherd's pie"]);
    expect(searchRecipes(MEALS, '')).toHaveLength(8);
    const days = setDay(USUAL, 4, { meal: 'thai', serves: 3 });
    expect(days[4]).toEqual({ meal: 'thai', serves: 3 });
    expect(USUAL[4]).toEqual({ meal: 'none', serves: 2 });
  });

  test('a recipe that no longer exists counts as no dinner', () => {
    expect(weekDemand([{ meal: 'deleted', serves: 2 }], book).size).toBe(0);
    expect(tonight({ days: [{ meal: null, serves: 2 }, { meal: 'deleted', serves: 2 }], book, cat: CAT, missed: [], topped: {}, today: 1 }).kind).toBe('empty');
  });

  test('adding an unknown ingredient to the stock take is refused', () => {
    expect(() => addStockItem([], {}, 'unicorn', CAT)).toThrow();
  });
});
