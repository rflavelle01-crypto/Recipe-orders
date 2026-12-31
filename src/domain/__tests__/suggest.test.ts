import { dueSoon, dueText, firstToUse, fromISODate, leftoverStock, mealIdeas, moreIdeas, pickerOptions, recipeBook, spareFood, spareNames, stockMatches, stockRowSub, byUseBy, type Day, type StockSeed, type SuggestInput } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

const today = fromISODate('2026-12-15');
const items: StockSeed[] = [
  { k: 'chorizo', q: 225, note: '' },
  { k: 'penne', q: 500, note: '' },
  { k: 'spinach', q: 200, note: '', useBy: '2026-12-17' },
  { k: 'halloumi', q: 225, note: '', useBy: '2026-12-16' },
];
const input = (over: Partial<SuggestInput> = {}): SuggestInput => ({ today, items, answers: {}, recipes: MEALS, book: recipeBook(MEALS), cat: CAT, days: [], ...over });
const on = (meal: string): Day => ({ meal, serves: 2 });

test('what to use soon: dated within three days, soonest first; not gone, past its date or far off', () => {
  expect(dueSoon(input()).map((i) => i.k)).toEqual(['halloumi', 'spinach']);
  expect(dueSoon(input({ answers: { halloumi: 'gone' } })).map((i) => i.k)).toEqual(['spinach']);
  const dated = (useBy: string) => input({ items: [{ k: 'spinach', q: 200, note: '', useBy }] });
  expect(dueSoon(dated('2026-12-18'))).toHaveLength(1);
  expect(dueSoon(dated('2026-12-19'))).toHaveLength(0);
  expect(dueSoon(dated('2026-12-14'))).toHaveLength(0);
});

test('use it up: a dinner that uses the first thing due; nothing once a planned dinner uses it', () => {
  const f = firstToUse(input())!;
  expect(f.item.k).toBe('halloumi');
  expect(f.suggestion!.recipe.ings.some((i) => i.k === 'halloumi')).toBe(true);
  const next = firstToUse(input({ days: [on('halloumi')], items: items.filter((i) => i.k === 'halloumi') }));
  expect(next).toBeNull();
  expect(firstToUse(input({ items: items.slice(0, 2) }))).toBeNull();
  // A shopped dinner counts too, but only one by the use-by date.
  const spinach = MEALS.find((m) => m.ings.some((i) => i.k === 'spinach'))!.id;
  const due = (iso: string) => dueSoon(input({ items: [items[2]!], dinners: [{ iso, meal: spinach }] }));
  expect(due('2026-12-17')).toHaveLength(0);
  expect(due('2026-12-18')).toHaveLength(1);
});

test('use it up with no recipe for it says so', () => {
  const f = firstToUse(input({ recipes: MEALS.filter((m) => !m.ings.some((i) => i.k === 'halloumi' || i.k === 'spinach')) }))!;
  expect(f.item.k).toBe('halloumi');
  expect(f.suggestion).toBeNull();
});

test('dates in words, and on the stock row', () => {
  expect(dueText('2026-12-15', today)).toBe('use by today');
  expect(dueText('2026-12-16', today)).toBe('use by tomorrow');
  expect(dueText('2026-12-17', today)).toBe('use by Thu 17 Dec');
  expect(stockRowSub(items[2]!, CAT)).toBe('200g · Use by Thu 17 Dec');
});

test('a date carries over to the next stock take unless more was bought', () => {
  const base = { days: [], book: {}, cat: CAT, pantry: { spinach: 200 }, useBy: { spinach: '2026-12-17' } };
  expect(leftoverStock({ ...base, bought: {} })[0]).toMatchObject({ k: 'spinach', useBy: '2026-12-17' });
  expect(leftoverStock({ ...base, bought: { spinach: 200 } })[0]!.useBy).toBeUndefined();
});

test('choosing a dinner: one like your usual, one not, none of them usual or planned', () => {
  const usual = [on('fajitas'), on('thai'), { meal: null, serves: 2 }];
  const a = mealIdeas(input(), usual);
  expect([a.usual!.like, a.usual!.recipe.id]).toEqual(['Chicken fajitas', 'halloumi']);
  expect(a.fresh!.recipe.id).not.toBe(a.usual!.recipe.id);
  expect(mealIdeas(input(), usual, 1).usual!.recipe.id).not.toBe('halloumi');
  expect(mealIdeas(input({ days: [on('halloumi')] }), usual).usual!.recipe.id).not.toBe('halloumi');
  // Nothing usual to compare with: only something new. Every recipe usual: neither.
  expect(mealIdeas(input(), []).usual).toBeNull();
  expect(mealIdeas(input(), [])!.fresh).not.toBeNull();
  expect(mealIdeas(input(), MEALS.map((m) => on(m.id)))).toEqual({ usual: null, fresh: null });
});

test('food at home that no planned dinner needs informs the ideas, checked or not', () => {
  // Halloumi wraps use the halloumi: with them planned it isn't spare; marked Gone it isn't there.
  expect(spareNames(input())).toContain('Halloumi');
  expect(spareFood(input({ days: [on('halloumi')] })).halloumi).toBeLessThanOrEqual(0);
  expect(spareNames(input({ answers: { halloumi: 'gone' } }))).not.toContain('Halloumi');
  // Bought for a day that's since changed: spare as well.
  const freed = input({ items: [], days: [{ meal: null, serves: 2, bought: { meal: 'halloumi', serves: 2 } }] });
  expect(spareNames(freed)).toContain('Halloumi');
  // The new idea is one that uses some of it.
  const { fresh } = mealIdeas(input(), []);
  expect(fresh!.recipe.ings.some((i) => items.some((x) => x.k === i.k))).toBe(true);
});

test('the stock list: dated food first, soonest first, then the rest', () => {
  const { dated, rest } = byUseBy(items);
  expect(dated.map((i) => i.k)).toEqual(['halloumi', 'spinach']);
  expect(rest.map((i) => i.k)).toEqual(['chorizo', 'penne']);
});

test('more ideas: what goes with the plan, what uses food at home, then the rest; each once, none coming up', () => {
  const g = moreIdeas(input({ days: [on('fajitas')] }));
  expect(g.plan.length).toBeGreaterThan(0);
  expect(g.plan[0]!.why).toMatch(/^Shares .* and .* with Chicken fajitas$/);
  expect(g.home.every((x) => x.have.length > 0)).toBe(true);
  expect(g.other.every((x) => x.have.length === 0)).toBe(true);
  const ids = [...g.plan, ...g.home, ...g.other].map((x) => x.recipe.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).not.toContain('fajitas');
  // Nothing planned: nothing to go with. Everything planned, or left out: no ideas.
  expect(moreIdeas(input()).plan).toEqual([]);
  expect(moreIdeas(input({ days: MEALS.map((m) => on(m.id)) }))).toEqual({ plan: [], home: [], other: [] });
  expect(moreIdeas(input(), new Set(MEALS.map((m) => m.id)))).toEqual({ plan: [], home: [], other: [] });
});

test('ratings: "not again" is never suggested but can still be chosen; favourites come first among equals', () => {
  const rate = (id: string, rating: 'favourite' | 'not_again') => MEALS.map((m) => (m.id === id ? { ...m, rating } : m));
  const bad = rate('halloumi', 'not_again');
  const g = moreIdeas(input({ recipes: bad }));
  expect([...g.plan, ...g.home, ...g.other].map((x) => x.recipe.id)).not.toContain('halloumi');
  expect(firstToUse(input({ recipes: bad, items: items.filter((i) => i.k === 'halloumi') }))!.suggestion).toBeNull();
  const pantry = { halloumi: 225, spinach: 200, tortillas: 8, pepper: 3, lime: 2 };
  const match = (recipes: typeof MEALS) => stockMatches({ recipes, cat: CAT, book: recipeBook(MEALS), pantry, days: [], day: -1, current: null }).map((o) => o.id);
  expect(match(MEALS)).toContain('halloumi');
  expect(match(bad)).not.toContain('halloumi');
  const list = (recipes: typeof MEALS) => pickerOptions({ recipes, cat: CAT, mode: 'tonight', current: null });
  expect(list(bad).at(-1)).toMatchObject({ id: 'halloumi', rating: 'not_again' });
  expect(list(rate(MEALS.at(-1)!.id, 'favourite'))[0]!.id).toBe(MEALS.at(-1)!.id);
});
