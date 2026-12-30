/**
 * Golden tests: every scenario in fixtures/prototype.json was produced by running the prototype's
 * own logic (scripts/prototype-harness.cjs). Here the same state goes through the domain module,
 * and what a screen would show must match the prototype exactly.
 */
import fixtures from './fixtures/prototype.json';
import {
  addDays,
  byAisle,
  carryLine,
  dayName,
  DAYS,
  defaultServes,
  derivePlanWeek,
  formatLong,
  fromHome,
  listJoin,
  missingToday,
  offerNoMeal,
  packText,
  pickerOptions,
  planDaySub,
  recipeBook,
  recipeSub,
  showUnused,
  stockRowSub,
  stockSummary,
  tonight,
  tonightLink,
  tonightMissingLine,
  tonightName,
  topUpCount,
  topUpList,
  unusedLine,
  usualDaySub,
  weekProgress,
  weekUse,
  type CalDate,
  type Day,
  type Kitchen,
  type PlanStep,
  type PlanWeek,
  type StockAnswer,
} from '..';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '../seed/prototype';

type ProtoState = {
  curNo: number;
  cur: { week: Day[]; missed: Record<string, boolean>; topped: Record<string, boolean> };
  step: number;
  stepMax: number;
  week: Day[];
  left: Record<string, StockAnswer>;
  extra: { k: string; q: number; note: string }[];
  carry: Record<string, boolean>;
  regs: Record<string, boolean>;
  ticked: Record<string, boolean>;
};
type Scenario = (typeof fixtures)['plan_mixed'] & { state: ProtoState };

const TODAY = 1; // the prototype's demo day: Tuesday of the current week
const FIRST_MONDAY: CalDate = { y: 2026, m: 11, d: 9 };
const kitchen: Kitchen = { cat: CAT, recipes: MEALS, regulars: REGULARS };
const book = recipeBook(MEALS);

const scenarios = Object.entries(fixtures).filter(([, f]) => 'state' in f) as [string, Scenario][];

function planOf(s: ProtoState): PlanWeek {
  return {
    step: Math.min(s.step, 2) as PlanStep,
    stepMax: Math.min(s.stepMax, 2) as PlanStep,
    days: s.week,
    stock: LEFTOVERS,
    extra: s.extra,
    answers: s.left,
    carry: Object.keys(s.carry),
    regularsOn: s.regs,
    ticked: s.ticked,
  };
}
const currentOf = (s: ProtoState) => ({ days: s.cur.week, book, cat: CAT, missed: Object.keys(s.cur.missed), topped: s.cur.topped, today: TODAY });
const planMonday = (s: ProtoState) => addDays(FIRST_MONDAY, 7 * (s.curNo + 1));
const curMonday = (s: ProtoState) => addDays(FIRST_MONDAY, 7 * s.curNo);

/**
 * Agreed copy changes since the prototype. Milestone 10 (plan any dates): "Week" becomes "Days",
 * and buttons no longer say "week". Milestone 17: nothing to confirm and no Save buttons.
 */
const AGREED: Record<string, string> = {
  Week: 'Plan',
  'Next: plan the week': 'Next: plan',
  'Done · set this week': 'Done',
};
const agreed = (s: string) => AGREED[s] ?? s.replace(/^Confirm week · /, 'Next: shop · ');

describe.each(scenarios)('prototype scenario %s', (_name, f) => {
  const s = f.state;
  const v = derivePlanWeek(planOf(s), kitchen);

  test('shopping list, aisle by aisle', () => {
    expect(v.list).toHaveLength(f.shop.count);
    const groups = byAisle(v.list).map((g) => ({
      aisle: g.aisle,
      items: g.items.map((i) => ({ name: i.name, sub: i.sub, pack: packText(i), on: !!s.ticked[i.key] })),
    }));
    // Agreed: "Household items", not "Regulars".
    const renamed = JSON.parse(JSON.stringify(f.shop.groups).replaceAll('"Regulars"', '"Household items"').replaceAll('"Regular"', '"Household item"'));
    expect(groups).toEqual(renamed);
    expect(v.ticks.label).toBe(f.shop.tickLabel);
    expect(v.ticks.pct).toBe(f.shop.pct);
  });

  test('Plan tab action bar', () => {
    // "Anything missing?" was a fourth step, and a shop is finished once something's ticked (agreed).
    // The stock check never blocks: what isn't ticked is gone.
    if (s.step === 0) return expect(v.action).toEqual({ label: 'Next: plan', disabled: false });
    if (s.step > 2 || (s.step === 2 && !v.ticks.got)) return;
    expect(v.action).toEqual({ label: agreed(f.cta!.label), disabled: f.cta!.disabled });
  });

  test('stock take', () => {
    expect(v.items.map((i) => ({ name: CAT[i.k]!.label, sub: stockRowSub(i, CAT) }))).toEqual(f.stock.rows);
    const carry = Object.keys(s.carry);
    expect(carry.length > 0).toBe(f.stock.hasCarry);
    if (carry.length) expect(carryLine(carry, CAT)).toBe(f.stock.carryLine!.replace('. Already on the list.', ''));
  });

  test('plan days, hint and unused stock', () => {
    const monday = planMonday(s);
    const days = s.week.map((d, i) => {
      const m = d.meal && d.meal !== 'none' ? book[d.meal]! : null;
      const home = m ? fromHome(m, v.pantry, CAT) : [];
      return { day: DAYS[i], date: String(addDays(monday, i).d), name: dayName(d, book), sub: planDaySub(d, book), hasHome: home.length > 0, serves: d.serves, home };
    });
    expect(days.map(({ home: _h, ...rest }) => rest)).toEqual(f.plan.days.map((d) => ({ day: d.day, date: d.date, name: d.name, sub: d.sub, hasHome: d.hasHome, serves: d.serves })));
    days.forEach((d, i) => {
      if (d.hasHome) expect(`Uses ${listJoin(d.home)} from home`).toBe(f.plan.days[i]!.homeLine);
    });
    expect(showUnused(v)).toBe(f.plan.hasUnused);
    if (f.plan.hasUnused) expect(unusedLine(v.unused, CAT)).toBe(f.plan.unusedLine!.replace('Not used by any dinner yet', 'Not used yet').replace(/\. Swap in .*$/, ''));
    expect(REGULARS.map((r) => ({ name: r.label, pack: r.packLabel, on: !!s.regs[r.k] }))).toEqual(f.plan.regs);
  });

  test('Home: the stock line', () => {
    expect(stockSummary(v.items, s.left)).toBe(f.home.stockSub);
  });

  test('Home: tonight, top-up and progress', () => {
    const cw = currentOf(s);
    const t = tonight(cw);
    expect(tonightName(t)).toBe(f.home.tnName);
    // Agreed change: a "No meal needed" day reads "Set for tonight · Change" (see rules.test.ts).
    if (t.kind !== 'none') expect(tonightLink(t)).toBe(f.home.tnLink);
    const missing = t.kind === 'meal' ? t.missing : [];
    expect(missing.length > 0).toBe(f.home.tnHasMissing);
    // Agreed: names the ingredient, or counts them.
    if (missing.length) expect(missingToday(missing)).toBe(missing.length === 1 ? `Missing ${missing[0]!.toLowerCase()}` : `${missing.length} ingredients missing`);
    expect(t.kind === 'meal' ? [{ t: t.recipe.time }, { t: `For ${t.serves}` }] : []).toEqual(f.home.tnChips);

    const top = topUpList(cw);
    expect(top.length > 0).toBe(f.home.hasTopUp);
    expect(top.map((x) => ({ name: x.name, pack: x.packLabel, on: x.on, sub: x.sub }))).toEqual(f.home.topUp);
    expect(topUpCount(top)).toBe(f.home.topUpCount);

    const p = weekProgress(s.cur.week, book, TODAY);
    expect([p.itemsUsed, p.dinnersCooked].map((x) => ({ value: String(x.value), total: String(x.total), pct: x.pct }))).toEqual(
      f.home.stats.map((x) => ({ value: x.value, total: x.total, pct: x.pct })),
    );
  });

  test('Tonight tab', () => {
    const t = tonight(currentOf(s));
    expect(t.kind === 'meal').toBe(f.tonight.isMeal);
    expect(t.kind === 'none').toBe(f.tonight.isNoMeal);
    expect(t.kind === 'empty').toBe(f.tonight.isEmpty);
    if (t.kind !== 'meal') return;
    expect(t.ingredients.map(({ name, qty, missing }) => ({ name, qty, missing }))).toEqual(f.tonight.ings);
    expect(t.recipe.steps).toEqual(f.tonight.steps);
    // Agreed: says it's on the Shop list.
    if (t.missing.length) expect(tonightMissingLine(t.missing)).toMatch(new RegExp(`^Still to buy: ${t.missing.join('.*')}$`));
  });

  test('recipe list and usual week', () => {
    const use = weekUse(s.week, book);
    expect(MEALS.map((m) => ({ name: m.name, sub: recipeSub(m), weekTag: (use[m.id] ?? []).join(', ') }))).toEqual(f.recipes);
    expect(USUAL.map((d, i) => ({ day: DAYS[i], name: dayName(d, book), sub: usualDaySub(d, book) }))).toEqual(f.usual.map(({ day, name, sub }) => ({ day, name, sub })));
  });

  test('current week dates', () => {
    expect(formatLong(addDays(curMonday(s), TODAY))).toMatch(/^Tuesday /);
  });
});

describe('prototype pickers', () => {
  type Pick = { title: string; noMeal: boolean; list: { name: string; note: string }[] };
  const cases: [string, keyof typeof fixtures, 'plan' | 'cur', number][] = [
    ['initial_tonightPicker', 'initial', 'cur', 1],
    ['plan_empty_picker', 'plan_empty', 'plan', 0],
    ['plan_usual_picker_wed', 'plan_usual_all_have', 'plan', 2],
    ['plan_mixed_picker_tue', 'plan_mixed', 'plan', 1],
  ];
  test.each(cases)('%s', (pickName, stateName, ctx, day) => {
    const s = (fixtures[stateName] as Scenario).state;
    const expected = fixtures[pickName as keyof typeof fixtures] as unknown as Pick;
    const v = derivePlanWeek(planOf(s), kitchen);
    const days = ctx === 'cur' ? s.cur.week : s.week;
    const current = days[day]!.meal;
    const opts = pickerOptions({
      recipes: MEALS,
      cat: CAT,
      mode: ctx === 'cur' ? 'tonight' : 'plan',
      current,
      unused: new Set(v.unused),
    });
    expect(opts.map((o) => ({ name: o.name, note: o.note }))).toEqual(expected.list);
    expect(offerNoMeal(current)).toBe(expected.noMeal);
    const monday = ctx === 'cur' ? curMonday(s) : planMonday(s);
    expect((ctx === 'cur' ? 'Tonight · ' : '') + formatLong(addDays(monday, day))).toBe(expected.title);
  });
});

test('picking sets serves the way the prototype does', () => {
  expect(defaultServes(book.fajitas!)).toBe(2);
  expect(defaultServes(book.shepherds!)).toBe(4);
  expect(defaultServes('none')).toBe(2);
});
