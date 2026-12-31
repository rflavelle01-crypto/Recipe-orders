import { dueSoon, dueText, firstToUse, fromISODate, leftoverStock, likeChoices, newWish, pickerOptions, recipeBook, spareFood, spareNames, stockMatches, stockRowSub, byUseBy, type Day, type StockSeed, type SuggestInput } from '@/domain';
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

test('food at home that no planned dinner needs informs the ideas, checked or not', () => {
  // Halloumi wraps use the halloumi: with them planned it isn't spare; marked Gone it isn't there.
  expect(spareNames(input())).toContain('Halloumi');
  expect(spareFood(input({ days: [on('halloumi')] })).halloumi).toBeLessThanOrEqual(0);
  expect(spareNames(input({ answers: { halloumi: 'gone' } }))).not.toContain('Halloumi');
  // Bought for a day that's since changed: spare as well.
  const freed = input({ items: [], days: [{ meal: null, serves: 2, bought: { meal: 'halloumi', serves: 2 } }] });
  expect(spareNames(freed)).toContain('Halloumi');
});

test('the stock list: dated food first, soonest first, then the rest', () => {
  const { dated, rest } = byUseBy(items);
  expect(dated.map((i) => i.k)).toEqual(['halloumi', 'spinach']);
  expect(rest.map((i) => i.k)).toEqual(['chorizo', 'penne']);
});

test('ratings: "not again" is never suggested but can still be chosen; favourites come first among equals', () => {
  const rate = (id: string, rating: 'favourite' | 'not_again') => MEALS.map((m) => (m.id === id ? { ...m, rating } : m));
  const bad = rate('halloumi', 'not_again');
  expect(firstToUse(input({ recipes: bad, items: items.filter((i) => i.k === 'halloumi') }))!.suggestion).toBeNull();
  const pantry = { halloumi: 225, spinach: 200, tortillas: 8, pepper: 3, lime: 2 };
  const match = (recipes: typeof MEALS) => stockMatches({ recipes, cat: CAT, book: recipeBook(MEALS), pantry, days: [], day: -1, current: null }).map((o) => o.id);
  expect(match(MEALS)).toContain('halloumi');
  expect(match(bad)).not.toContain('halloumi');
  const list = (recipes: typeof MEALS) => pickerOptions({ recipes, cat: CAT, mode: 'tonight', current: null });
  expect(list(bad).at(-1)).toMatchObject({ id: 'halloumi', rating: 'not_again' });
  expect(list(rate(MEALS.at(-1)!.id, 'favourite'))[0]!.id).toBe(MEALS.at(-1)!.id);
});

test('searching for new ideas: like a favourite or a usual dinner, or unlike the usual ones', () => {
  const usual = [on('thai'), on('fajitas'), on('thai'), { meal: null, serves: 2 }, { meal: 'none', serves: 2 }];
  const rated = MEALS.map((m) => (m.id === 'halloumi' ? { ...m, rating: 'favourite' as const } : m.id === 'thai' ? { ...m, rating: 'not_again' as const } : m));
  const ids = likeChoices(rated, usual).map((r) => r.id);
  expect(ids.slice(0, 2)).toEqual(['halloumi', 'fajitas']);
  expect(ids).not.toContain('thai');
  expect(ids).toHaveLength(5);
  expect(newWish(usual, recipeBook(MEALS))).toBe('something new, unlike Thai green curry and Chicken fajitas');
  expect(newWish([], {})).toBe('something new for a weeknight');
});
