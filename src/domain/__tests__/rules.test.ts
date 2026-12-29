/** Spec section 6, rule by rule, with the prototype's numbers. */
import fixtures from './fixtures/prototype.json';
import {
  addStockItem,
  answer,
  byAisle,
  chooseFix,
  defaultServes,
  derivePlanWeek,
  finishPlan,
  finishWeek,
  formatQty,
  gapList,
  goToStep,
  listJoin,
  missingKeys,
  newPlanWeek,
  nextWeekStatus,
  nice,
  offerNoMeal,
  packsFor,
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
  type Kitchen,
  type PlanProgress,
  type PlanWeek,
} from '..';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '../seed/prototype';

const book = recipeBook(MEALS);
const kitchen: Kitchen = { cat: CAT, recipes: MEALS, regulars: REGULARS };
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

  test('one of each regular that is on, in the Regulars aisle, last', () => {
    const items = list({ regularsOn: { loo: true } });
    const groups = byAisle(items);
    expect(groups.map((g) => g.aisle)).toEqual(['Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard', 'Regulars']);
    expect(groups.at(-1)!.items).toEqual([{ key: 'rg_loo', kind: 'regular', aisle: 'Regulars', name: 'Toilet roll', packs: 1, packLabel: '9 pack', sub: 'Regular' }]);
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

  test('one gap card per dinner with something missing', () => {
    const gaps = gapList(USUAL, book, new Set(['lime']), {});
    expect(gaps.map((g) => g.recipe.name)).toEqual(['Chicken fajitas', 'Thai green curry', 'Salmon & potato traybake']);
    expect(gaps.every((g) => g.missing[0] === 'lime')).toBe(true);
  });

  test('a swapped dinner keeps its card even with nothing missing', () => {
    const gaps = gapList(USUAL, book, new Set(), { 3: 'swapped' });
    expect(gaps).toEqual([{ day: 3, recipe: book.bolognese, missing: [] }]);
  });

  test('choosing a fix again clears it', () => {
    expect(chooseFix(chooseFix({}, 1, 'later'), 1, 'later')[1]).toBeUndefined();
  });

  test('finishing: Buy later carries over; Buy later and Cook without become missed in shop', () => {
    const gaps = gapList(USUAL, book, new Set(['tortillas', 'coconut', 'salmon']), {});
    expect(finishPlan(gaps, { 0: 'without', 1: 'later', 2: 'swapped' })).toEqual({ carry: ['coconut'], missed: ['tortillas', 'coconut'] });
  });
});

describe('the plan week end to end', () => {
  test('finishing the prototype week makes it the current week, carrying "Buy later" items', () => {
    const s = fixtures.gaps_resolved.state;
    const plan: PlanWeek = {
      step: 3,
      stepMax: 3,
      days: s.week,
      stock: LEFTOVERS,
      extra: s.extra,
      answers: s.left as PlanWeek['answers'],
      carry: [],
      regularsOn: s.regs,
      ticked: s.ticked,
      fixes: s.fix as PlanWeek['fixes'],
    };
    const { current, plan: next } = finishWeek(plan, kitchen, LEFTOVERS);
    const after = fixtures.finished.state;
    expect(current).toEqual({ days: after.cur.week, missed: Object.keys(after.cur.missed), topped: {} });
    expect(next).toEqual(newPlanWeek(LEFTOVERS, Object.keys(after.carry), REGULARS));
    expect(next.regularsOn).toEqual(after.regs);
  });

  test('finishing with an unresolved gap is refused', () => {
    const s = fixtures.gaps_open.state;
    const plan = { ...newPlanWeek(LEFTOVERS, [], REGULARS), step: 3, stepMax: 3, days: s.week, extra: s.extra, answers: s.left, regularsOn: s.regs, ticked: s.ticked } as PlanWeek;
    expect(derivePlanWeek(plan, kitchen).progress.unresolved).toBe(2);
    expect(() => finishWeek(plan, kitchen, LEFTOVERS)).toThrow();
  });

  test('going to a step raises the furthest step reached, going back does not lower it', () => {
    expect(goToStep(0, 2)).toEqual({ step: 2, stepMax: 2 });
    expect(goToStep(3, 0)).toEqual({ step: 0, stepMax: 3 });
  });
});

describe('next week status', () => {
  const base: PlanProgress = { step: 0, stepMax: 0, anyAnswered: false, planned: 0, days: 7, dinners: 0, open: 5, listCount: 0, ticked: 0, unresolved: 0 };
  test.each([
    [{}, 'Not started', 'Starts with a stock take', 'Start'],
    [{ anyAnswered: true }, 'In progress', 'Stock take started', 'Continue'],
    [{ planned: 1 }, 'In progress', '1 of 7 days planned', 'Continue'],
    [{ step: 1, stepMax: 1, planned: 3 }, 'In progress', '3 of 7 days planned', 'Continue'],
    [{ step: 2, stepMax: 2, listCount: 22 }, 'Ready to shop', '22 items on the list', 'Go shopping'],
    [{ step: 2, stepMax: 2, listCount: 22, ticked: 19 }, 'Ready to shop', '19 of 22 got so far', 'Continue'],
    [{ step: 3, stepMax: 3, ticked: 19, unresolved: 2 }, 'Completed', '2 dinners missing something', 'Sort gaps'],
    [{ step: 3, stepMax: 3, ticked: 1 }, 'Completed', 'Shopped · 1 item got', 'Finish'],
  ] as const)('%j → %s', (over, label, sub, button) => {
    const n = nextWeekStatus({ ...base, ...over });
    expect([n.label, n.sub, n.button]).toEqual([label, sub, button]);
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

  test('fix mode puts recipes needing fewest things not bought first', () => {
    const got = new Set(Object.keys(CAT).filter((k) => k !== 'coconut' && k !== 'pasta' && k !== 'mince'));
    const opts = pickerOptions({ recipes: MEALS, cat: CAT, mode: 'fix', current: null, got });
    expect(opts.at(-1)).toMatchObject({ name: 'Spaghetti bolognese', note: 'Needs 2 things you didn’t buy', tone: 'warn' });
    expect(opts.at(-2)).toMatchObject({ name: 'Thai green curry', note: 'Needs 1 thing you didn’t buy' });
    expect(opts[0]).toMatchObject({ name: 'Chicken fajitas', note: 'Uses only what you’ve got', tone: 'good' });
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
