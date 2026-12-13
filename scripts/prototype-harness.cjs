// Runs the prototype's own logic (docs/design/meal-planner-design.dc.html) in Node
// and records what it shows for scripted scenarios. The output is the golden
// fixture the domain module is tested against.
// Run: node scripts/prototype-harness.cjs
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '../docs/design/meal-planner-design.dc.html'), 'utf8');
const src = html.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];

class DCLogic {
  constructor(props) { this.props = props; }
  setState(patch) { this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch); }
}
// Toast timers are irrelevant here.
const noTimers = { setTimeout: () => 0, clearTimeout: () => {} };
const Component = new Function('DCLogic', 'setTimeout', 'clearTimeout', `${src}\nreturn Component;`)(DCLogic, noTimers.setTimeout, noTimers.clearTimeout);

const app = () => new Component({});
const v = (c) => c.renderVals();
const strip = (x) => JSON.parse(JSON.stringify(x, (k, val) => (typeof val === 'function' ? undefined : val)));

function snapshot(c) {
  c.setState({ tab: 'week' });
  const r = v(c);
  const st = c.state;
  return strip({
    state: { curNo: st.curNo, cur: st.cur, step: st.step, stepMax: st.stepMax, week: st.week, left: st.left, extra: st.extra, carry: st.carry, regs: st.regs, ticked: st.ticked, fix: st.fix },
    eyebrow: r.eyebrow, title: r.title,
    cta: r.showCta ? { label: r.ctaLabel, disabled: r.ctaDisabled === 'true', secondary: r.hasSecondary ? r.secondaryLabel : null } : null,
    home: {
      tnName: r.tnName, tnLink: r.tnLink, tnChips: r.tnChips, tnHasMissing: r.tnHasMissing, tnMissedChip: r.tnMissedChip,
      hasTopUp: r.hasTopUp, topUp: r.topUp.map((t) => ({ name: t.name, pack: t.pack, on: t.on, sub: t.sub })), topUpCount: r.topUpCount,
      nextRange: r.nextRange, nextStatus: r.nextStatus, nextSub: r.nextSub, nextBtn: r.nextBtn,
      nextSegs: r.nextSegs.map((s) => ({ label: s.label, state: /2E6A4E/.test(s.bar) ? 'done' : /B93A12/.test(s.bar) ? 'current' : 'todo' })),
      stockSub: r.stockSub, stats: r.stats.map((s) => ({ value: s.value, total: s.total, label: s.label, pct: Number(s.bar.match(/\d+/)[0]) })),
    },
    tonight: { isMeal: r.tnIsMeal, isNoMeal: r.tnIsNoMeal, isEmpty: r.tnIsEmpty, time: r.tnTime, serves: r.tnServes, ings: r.tnIngs, hasMissing: r.tnHasMissing, missingLine: r.tnMissingLine, steps: r.tnSteps.map((s) => s.text), noSteps: r.tnNoSteps },
    stock: { rows: r.stockRows.map((x) => ({ name: x.name, sub: x.sub })), leftCount: r.leftCount, hasCarry: r.hasCarry, carryLine: r.carryLine },
    plan: { days: r.planDays.map((d) => ({ day: d.day, date: d.date, name: d.name, sub: d.sub, hasHome: d.hasHome, homeLine: d.homeLine, isMeal: d.isMeal, isTakeaway: d.isTakeaway, serves: d.serves, pickLabel: d.pickLabel, groupLabel: d.groupLabel })), hint: r.planHint, hasUnused: r.hasUnused, unusedLine: r.unusedLine, regs: r.regRows.map((x) => ({ name: x.name, pack: x.pack, on: x.on })) },
    shop: { count: r.basketCount, tickLabel: r.tickLabel, pct: Number(r.tickBar.match(/\d+/)[0]), listEmpty: r.listEmpty, groups: r.tickGroups.map((g) => ({ aisle: g.aisle, items: g.items.map((i) => ({ name: i.name, sub: i.sub, pack: i.pack, on: i.on })) })) },
    gaps: { list: r.gaps.map((g) => ({ day: g.day, name: g.name, missing: g.missing, resolved: g.resolved, status: g.status })), noGaps: r.noGaps, repeatLine: r.repeatLine },
    recipes: r.recipeRows.map((x) => ({ name: x.name, sub: x.sub, weekTag: x.weekTag })),
    usual: r.usualDays.map((d) => ({ day: d.day, name: d.name, sub: d.sub })),
  });
}
function picker(c, ctx, day, fix) {
  c.setState({ sheet: 'pick', pickCtx: ctx, pickDay: day, pickFix: fix, pQuery: '' });
  const r = v(c);
  const out = { title: r.sheetTitle, noMeal: r.showTakeawayOpt, list: r.pickList.map((p) => ({ name: p.name, note: p.note })) };
  c.setState({ sheet: null });
  return out;
}
const cta = (c) => { c.setState({ tab: 'week' }); v(c).ctaAction(); };
const stockIdx = (c, name) => v(c).stockRows.findIndex((x) => x.name === name);
const tick = (c, name) => { for (const g of v(c).tickGroups) for (const i of g.items) if (i.name === name) return i.toggle(); throw new Error('no item ' + name); };
const tickAllExcept = (c, names) => { for (const g of v(c).tickGroups) for (const i of g.items) if (!names.includes(i.name) && !i.on) tick(c, i.name); };

const out = {};

// 1. Fresh app: Tuesday of the current week, nothing planned for next week.
let c = app();
out.initial = snapshot(c);
out.initial_tonightPicker = picker(c, 'cur', 1, false);

// 2. Stock take: two answered, one cleared again.
c = app();
v(c).stockRows[0].setA(); v(c).stockRows[1].setB(); v(c).stockRows[2].setA(); v(c).stockRows[2].setA();
out.stock_partial = snapshot(c);

// 3. Everything Have, usual week loaded, default regulars: the 22-item list.
c = app();
v(c).stockRows.forEach((_, i) => v(c).stockRows[i].setA());
cta(c);
out.plan_empty = snapshot(c);
out.plan_empty_picker = picker(c, 'plan', 0, false);
v(c).loadUsual();
out.plan_usual_all_have = snapshot(c);
out.plan_usual_picker_wed = picker(c, 'plan', 2, false);

// 4. Mixed answers, an added item, serves changes, a regular toggled, a day swapped to No meal needed.
c = app();
v(c).stockRows[stockIdx(c, 'Chorizo ring')].setB();
v(c).stockRows[stockIdx(c, 'Penne')].setA();
v(c).stockRows[stockIdx(c, 'Baby spinach')].setA();
v(c).stockRows[stockIdx(c, 'Soured cream')].setB();
v(c).stockRows[stockIdx(c, 'Tortilla wraps')].setA();
c.setState({ sheet: 'ing', ingCtx: 'stock', iQuery: '' });
v(c).ingOptions.find((o) => o.name === 'Halloumi').add();
cta(c);
v(c).loadUsual();
v(c).planDays[0].more(); v(c).planDays[0].more(); // Mon for 4
v(c).planDays[6].less(); // Sun for 3
v(c).regRows[3].toggle(); // toilet roll on
v(c).regRows[1].toggle(); // bread off
c.setState({ sheet: 'pick', pickCtx: 'plan', pickDay: 3, pickFix: false, pQuery: '' });
v(c).pickTakeaway(); // Thu: no meal needed
out.plan_mixed = snapshot(c);
out.plan_mixed_picker_tue = picker(c, 'plan', 1, false);

// 5. Shop: tick everything except coconut milk and tortilla wraps, then finish the shop.
cta(c);
out.shop_start = snapshot(c);
tickAllExcept(c, ['Coconut milk', 'Tortilla wraps', 'Semi-skimmed milk']);
out.shop_partial = snapshot(c);
cta(c);
out.gaps_open = snapshot(c);
const gapIdx = (name) => v(c).gaps.findIndex((g) => g.name === name);
out.gaps_picker_fix = picker(c, 'plan', 1, true);
v(c).gaps[gapIdx('Thai green curry')].later();
out.gaps_one_resolved = snapshot(c);
v(c).gaps[gapIdx('Chicken fajitas')].without();
out.gaps_resolved = snapshot(c);

// 6. Finish: the plan becomes the current week; missed items drive Home and Tonight.
cta(c);
out.finished = snapshot(c);
// Tick a top-up item.
const firstTop = v(c).topUp[0];
if (firstTop) firstTop.toggle();
out.finished_topped = snapshot(c);
// Carry-over shows on the next stock take and the next list.
v(c).stockRows.forEach((_, i) => v(c).stockRows[i].setB());
cta(c);
v(c).loadUsual();
out.next_plan_with_carry = snapshot(c);

// 7. Swap in the gap picker.
c = app();
v(c).stockRows.forEach((_, i) => v(c).stockRows[i].setA());
cta(c); v(c).loadUsual(); cta(c);
tickAllExcept(c, ['Coconut milk']);
cta(c);
c.setState({ sheet: 'pick', pickCtx: 'plan', pickDay: 1, pickFix: true, pQuery: '' });
const pickChorizo = v(c).pickList.find((p) => p.name === 'Halloumi wraps');
pickChorizo.pick();
out.gaps_after_swap = snapshot(c);

// 8. Everything ticked: no gaps.
c = app();
v(c).stockRows.forEach((_, i) => v(c).stockRows[i].setA());
cta(c); v(c).loadUsual(); cta(c);
tickAllExcept(c, []);
out.shop_all_ticked = snapshot(c);
cta(c);
out.gaps_none = snapshot(c);

// 9. Nothing to buy: only Friday (no meal) planned and all regulars off.
c = app();
v(c).stockRows.forEach((_, i) => v(c).stockRows[i].setA());
cta(c);
c.setState({ sheet: 'pick', pickCtx: 'plan', pickDay: 4, pickFix: false, pQuery: '' });
v(c).pickTakeaway();
v(c).regRows.forEach((r) => { if (r.on) r.toggle(); });
out.plan_only_no_meal = snapshot(c);

const file = process.argv[2] || path.join(__dirname, '../src/domain/__tests__/fixtures/prototype.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
if (!process.argv[2]) console.log('Wrote', Object.keys(out).length, 'scenarios to', path.relative(process.cwd(), file));
