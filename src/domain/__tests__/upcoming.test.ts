import { boughtFood, buyFirst, dayLabels, daysToPlan, nextDinners, recipeBook, sameFood, shoppedStatus, upcoming, type AheadPlan, type Day } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

const today = { y: 2026, m: 12, d: 15 }; // Tuesday
const book = recipeBook(MEALS);
const on = (meal: string | null, serves = 2): Day => ({ meal, serves });
const shop = (weekId: string, weekStart: string, days: Day[], over: Partial<AheadPlan['week']> = {}): AheadPlan => ({ weekId, weekStart, week: { days, missed: [], topped: {}, ...over } });

const now = shop('now', '2026-12-14', [on('thai'), on('thai'), on('fajitas'), on(null), on('none')], { missed: ['coconut'], cooked: { 1: true } }); // to Fri 18
const plan = { weekStart: '2026-12-19', days: [on('halloumi'), on(null)] }; // Sat 19, Sun 20
const days = (over: Partial<Parameters<typeof upcoming>[0]> = {}) => upcoming({ today, shopped: [now], plan, book, count: 7, ...over });

test('each day belongs to one plan: shopped, the one being made, or none yet', () => {
  expect(days().map((d) => [d.iso.slice(8), d.day?.meal ?? null, d.source, d.status])).toEqual([
    ['15', 'thai', 'shopped', 'confirmed'],
    ['16', 'fajitas', 'shopped', 'confirmed'],
    ['17', null, 'shopped', 'none'],
    ['18', 'none', 'shopped', 'confirmed'],
    ['19', 'halloumi', 'plan', 'planned'],
    ['20', null, 'plan', 'none'],
    ['21', null, 'new', 'none'],
  ]);
  expect(days()[0]).toMatchObject({ cooked: true, waiting: ['coconut'] });
});

test('the plan finished last wins; a day changed in the plan being made is that plan’s', () => {
  const later = shop('later', '2026-12-16', [on('bolognese')]);
  expect(days({ shopped: [now, later] })[1]).toMatchObject({ weekId: 'later', day: on('bolognese') });
  const bought = { meal: 'fajitas', serves: 2 };
  const kept = { weekStart: '2026-12-16', days: [{ ...on('fajitas'), bought }] };
  expect(days({ plan: kept })[1]!.source).toBe('shopped');
  expect(days({ plan: { ...kept, days: [{ ...on(null), bought }] } })[1]).toMatchObject({ source: 'plan', status: 'none' });
  // A cleared shopped day, planned again in the plan being made.
  expect(days({ plan: { weekStart: '2026-12-17', days: [on('thai')] } })[2]).toMatchObject({ source: 'plan', status: 'planned' });
});

test('days to plan are the ones with nothing chosen, cleared shopped days too', () => {
  expect(dayLabels(daysToPlan(days()), today)).toEqual(['Thu', 'Sun', 'Mon 21 Dec']);
  expect(dayLabels(daysToPlan(days({ shopped: [], plan: null })), today)).toEqual(['today', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon 21 Dec']);
});

test('Coming up: the next three dinners after today, not days without one', () => {
  const far = shop('far', '2026-12-22', [on('thai'), on('bolognese')]);
  expect(nextDinners(days({ shopped: [now, far], count: 14 }), today, book).map((d) => [d.iso.slice(8), d.day!.meal])).toEqual([['16', 'fajitas'], ['19', 'halloumi'], ['22', 'thai']]);
});

test('food bought for a day leaves out what it’s still waiting for, and days not shopped', () => {
  const [tue, wed, thu, , sat] = days();
  expect(boughtFood(tue!, book)).not.toHaveProperty('coconut');
  expect(Object.keys(boughtFood(tue!, book)).length).toBeGreaterThan(0);
  expect(boughtFood(wed!, book)).toHaveProperty('tortillas');
  expect(boughtFood(thu!, book)).toEqual({});
  expect(boughtFood(sat!, book)).toEqual({});
});

test('a different dinner for the same food: most of it used first, none already coming up', () => {
  const food = boughtFood(days()[1]!, book);
  const options = sameFood({ food, left: {}, book, cat: CAT, not: new Set(['fajitas', 'thai']) });
  expect(options.map((o) => o.id)).not.toContain('fajitas');
  expect(options.map((o) => o.id)).not.toContain('thai');
  expect(options[0]!.note).toMatch(/^Uses .* · (\d+ to buy|nothing to buy)$/);
});

test('buy first: what tonight and tomorrow need, bought or not; nothing for a cooked dinner', () => {
  const args = { shopped: [now], plan: plan.days, book, pantry: {} };
  expect([...buyFirst({ days: days(), ...args })]).toEqual([]);
  const uncooked = shop('now', '2026-12-14', now.week.days, { missed: ['coconut'], topped: { coconut: true } });
  expect([...buyFirst({ ...args, days: days({ shopped: [uncooked] }), shopped: [uncooked] })]).toEqual(['coconut']);
  const fresh = { weekStart: '2026-12-15', days: [on('halloumi'), on(null), on('bolognese')] };
  const first = buyFirst({ days: days({ shopped: [], plan: fresh }), shopped: [], plan: fresh.days, book, pantry: {} });
  expect(first.has('halloumi')).toBe(true);
  expect(first.has('mince')).toBe(false);
});

test('Shopped only when everything’s in; Planned while nothing is', () => {
  const fajitas = on('fajitas');
  const all = book.fajitas!.ings.map((i) => i.k);
  expect(shoppedStatus(fajitas, [], book)).toBe('confirmed');
  expect(shoppedStatus(fajitas, ['tortillas'], book)).toBe('part');
  expect(shoppedStatus(fajitas, all, book)).toBe('planned');
  expect(shoppedStatus(on('none'), [], book)).toBe('confirmed');
  const waiting = shop('now', '2026-12-15', [on('thai')], { missed: ['coconut'] });
  expect(days({ shopped: [waiting] })[0]!.status).toBe('part');
});
