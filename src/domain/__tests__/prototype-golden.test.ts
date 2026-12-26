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
  formatRange,
  formatShort,
  fromHome,
  listJoin,
  missedChip,
  offerNoMeal,
  packText,
  pickerOptions,
  planDaySub,
  planHint,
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
  type GapChoice,
  type Kitchen,
  type PlanStep,
  type PlanWeek,
  type StockAnswer,
} from '..';
import { gapText } from '../gaps';
import { CAT, LEFTOVERS, MEALS, REGULARS, USUAL } from '../seed/prototype';

type ProtoState = {
  curNo: number;
  cur: { week: Day[]; missed: Record<string, boolean>; topped: Record<string, boolean> };
  step: PlanStep;
  stepMax: PlanStep;
  week: Day[];
  left: Record<string, StockAnswer>;
  extra: { k: string; q: number; note: string }[];
  carry: Record<string, boolean>;
  regs: Record<string, boolean>;
  ticked: Record<string, boolean>;
  fix: Record<string, GapChoice>;
};
type Scenario = (typeof fixtures)['plan_mixed'] & { state: ProtoState };

const TODAY = 1; // the prototype's demo day: Tuesday of the current week
const FIRST_MONDAY: CalDate = { y: 2026, m: 11, d: 9 };
const kitchen: Kitchen = { cat: CAT, recipes: MEALS, regulars: REGULARS };
const book = recipeBook(MEALS);

const scenarios = Object.entries(fixtures).filter(([, f]) => 'state' in f) as [string, Scenario][];

function planOf(s: ProtoState): PlanWeek {
  return {
    step: s.step,
    stepMax: s.stepMax,
    days: s.week,
    stock: LEFTOVERS,
    extra: s.extra,
    answers: s.left,
    carry: Object.keys(s.carry),
    regularsOn: s.regs,
    ticked: s.ticked,
    fixes: s.fix as PlanWeek['fixes'],
  };
}
const currentOf = (s: ProtoState) => ({ days: s.cur.week, book, cat: CAT, missed: Object.keys(s.cur.missed), topped: s.cur.topped, today: TODAY });
const planMonday = (s: ProtoState) => addDays(FIRST_MONDAY, 7 * (s.curNo + 1));
const curMonday = (s: ProtoState) => addDays(FIRST_MONDAY, 7 * s.curNo);

/**
 * Agreed copy changes since the prototype. Milestone 10 (plan any dates): "Week" becomes "Days",
 * and buttons no longer say "week".
 */
const AGREED: Record<string, string> = {
  Week: 'Days',
  'Next: plan the week': 'Next: plan your days',
  'Done · set this week': 'Done · set the plan',
};
const agreed = (s: string) => AGREED[s] ?? s.replace(/^Confirm week · /, 'Confirm · ');

describe.each(scenarios)('prototype scenario %s', (_name, f) => {
  const s = f.state;
  const v = derivePlanWeek(planOf(s), kitchen);

  test('shopping list, aisle by aisle', () => {
    expect(v.list).toHaveLength(f.shop.count);
    const groups = byAisle(v.list).map((g) => ({
      aisle: g.aisle,
      items: g.items.map((i) => ({ name: i.name, sub: i.sub, pack: packText(i), on: !!s.ticked[i.key] })),
    }));
    expect(groups).toEqual(f.shop.groups);
    expect(v.ticks.label).toBe(f.shop.tickLabel);
    expect(v.ticks.pct).toBe(f.shop.pct);
  });

  test('Plan tab action bar', () => {
    expect(v.action).toEqual({ label: agreed(f.cta!.label), disabled: f.cta!.disabled, ...(f.cta!.secondary ? { secondary: f.cta!.secondary } : {}) });
  });

  test('stock take', () => {
    expect(v.items.map((i) => ({ name: CAT[i.k]!.label, sub: stockRowSub(i, CAT) }))).toEqual(f.stock.rows);
    const carry = Object.keys(s.carry);
    expect(carry.length > 0).toBe(f.stock.hasCarry);
    if (carry.length) expect(carryLine(carry, CAT)).toBe(f.stock.carryLine);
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
    expect(planHint(v.progress.planned)).toBe(f.plan.hint);
    expect(showUnused(v)).toBe(f.plan.hasUnused);
    if (f.plan.hasUnused) expect(unusedLine(v.unused, CAT)).toBe(f.plan.unusedLine);
    expect(REGULARS.map((r) => ({ name: r.label, pack: r.packLabel, on: !!s.regs[r.k] }))).toEqual(f.plan.regs);
  });

  test('gap cards', () => {
    const monday = planMonday(s);
    const gaps = v.gaps.map((g) => {
      const t = gapText(g, s.fix[g.day], CAT);
      return { day: formatLong(addDays(monday, g.day)), name: g.recipe.name, missing: t.missing, resolved: t.resolved, status: t.status };
    });
    expect(gaps).toEqual(f.gaps.list);
    expect(gaps.length === 0).toBe(f.gaps.noGaps);
    expect(`Once you’re done, Home shows this week from ${DAYS[0]} ${formatShort(monday)}.`).toBe(f.gaps.repeatLine);
  });

  test('Home: next week card', () => {
    const monday = planMonday(s);
    expect(formatRange(monday, addDays(monday, 6))).toBe(f.home.nextRange);
    expect({ status: v.next.label, sub: v.next.sub, btn: v.next.button }).toEqual({ status: f.home.nextStatus, sub: f.home.nextSub, btn: f.home.nextBtn });
    expect(v.segments).toEqual(f.home.nextSegs.map((g) => ({ ...g, label: agreed(g.label) })));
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
    expect(missedChip(missing.length)).toBe(f.home.tnMissedChip);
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
    if (t.missing.length) expect(tonightMissingLine(t.missing)).toBe(f.tonight.missingLine);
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
  const cases: [string, keyof typeof fixtures, 'plan' | 'cur', number, boolean][] = [
    ['initial_tonightPicker', 'initial', 'cur', 1, false],
    ['plan_empty_picker', 'plan_empty', 'plan', 0, false],
    ['plan_usual_picker_wed', 'plan_usual_all_have', 'plan', 2, false],
    ['plan_mixed_picker_tue', 'plan_mixed', 'plan', 1, false],
    ['gaps_picker_fix', 'gaps_open', 'plan', 1, true],
  ];
  test.each(cases)('%s', (pickName, stateName, ctx, day, fix) => {
    const s = (fixtures[stateName] as Scenario).state;
    const expected = fixtures[pickName as keyof typeof fixtures] as unknown as Pick;
    const v = derivePlanWeek(planOf(s), kitchen);
    const days = ctx === 'cur' ? s.cur.week : s.week;
    const current = days[day]!.meal;
    const opts = pickerOptions({
      recipes: MEALS,
      cat: CAT,
      mode: fix ? 'fix' : ctx === 'cur' ? 'tonight' : 'plan',
      current,
      got: v.got,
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
