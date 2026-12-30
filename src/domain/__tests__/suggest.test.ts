import { dueSoon, dueText, firstToUse, fromISODate, leftoverStock, mealIdeas, quickCheck, recipeBook, recipeIdea, spareFood, spareNames, stockRowSub, stockSuggestion, type Day, type StockSeed, type SuggestInput } from '@/domain';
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

test('from your stock: least to buy, using what is due first; never one already coming up', () => {
  const s = stockSuggestion(input())!;
  expect(s.have.length).toBeGreaterThan(0);
  expect(stockSuggestion(input({ dinners: [{ iso: '2026-12-20', meal: s.recipe.id }] }))?.recipe.id).not.toBe(s.recipe.id);
  expect(stockSuggestion(input({ items: [] }))).toBeNull();
});

test('something different: the same all day, another tomorrow, not the stock one or one planned', () => {
  const a = recipeIdea(input(), 'thai')!;
  expect(recipeIdea(input(), 'thai')!.recipe.id).toBe(a.recipe.id);
  expect(recipeIdea(input({ today: fromISODate('2026-12-16') }), 'thai')!.recipe.id).not.toBe(a.recipe.id);
  expect(a.recipe.id).not.toBe('thai');
  expect(recipeIdea(input({ days: MEALS.map((m) => on(m.id)) }))).toBeNull();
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
  expect(a.more).toBe(true);
  expect(mealIdeas(input(), usual, 1).usual!.recipe.id).not.toBe('halloumi');
  expect(mealIdeas(input({ days: [on('halloumi')] }), usual).usual!.recipe.id).not.toBe('halloumi');
  // Nothing usual to compare with: only something new. Every recipe usual: neither.
  expect(mealIdeas(input(), []).usual).toBeNull();
  expect(mealIdeas(input(), [])!.fresh).not.toBeNull();
  expect(mealIdeas(input(), MEALS.map((m) => on(m.id)))).toEqual({ usual: null, fresh: null, more: false });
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

test('the quick stock check: food coming dinners use, or close to (or past) its date', () => {
  const dated = [...items.map((i) => ({ ...i, useBy: undefined })), { k: 'milk', q: 1, note: '', useBy: '2026-12-14' }, { k: 'cream', q: 1, note: '', useBy: '2026-12-30' }];
  expect(quickCheck(input({ items: dated })).map((i) => i.k)).toEqual(['milk']);
  expect(quickCheck(input({ items: dated, dinners: [{ iso: '2026-12-16', meal: 'halloumi' }] })).map((i) => i.k)).toEqual(['spinach', 'halloumi', 'milk']);
});
