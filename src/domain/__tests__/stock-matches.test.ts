import { recipeBook, stockMatches, type Day } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

const book = recipeBook(MEALS);
const empty: Day[] = Array.from({ length: 3 }, () => ({ meal: null, serves: 2 }));
const base = { recipes: MEALS, cat: CAT, book, days: empty, day: 0, current: null };

test('recipes with at least half their ingredients at home, fewest missing first', () => {
  const pantry = { chicken: 400, pepper: 2, onion: 1, tortillas: 6, sourcream: 150 };
  const out = stockMatches({ ...base, pantry });
  expect(out[0]).toMatchObject({ id: 'fajitas', note: 'Have 5 of 6 · need limes', tone: 'good' });
  expect(out.every((o) => o.tone === 'good')).toBe(true);
  // Nothing at home: nothing to suggest.
  expect(stockMatches({ ...base, pantry: {} })).toEqual([]);
});

test('everything there, and more than two things missing', () => {
  const pantry = { chicken: 400, pepper: 2, onion: 1, tortillas: 6, sourcream: 150, lime: 1 };
  expect(stockMatches({ ...base, pantry })[0]).toMatchObject({ id: 'fajitas', note: 'Have everything' });
  const pasta = stockMatches({ ...base, pantry: { chorizo: 225, penne: 500, spinach: 200 } });
  expect(pasta.find((o) => o.id === 'chorizo')?.note).toBe('Have 3 of 6 · need 3 things');
});

test('stock other planned days use up doesn’t count; the day itself and its dinner are left out', () => {
  const pantry = { chicken: 400, pepper: 2, onion: 1, tortillas: 6, sourcream: 150, lime: 1 };
  const days: Day[] = [{ meal: null, serves: 2 }, { meal: 'fajitas', serves: 2 }, { meal: null, serves: 2 }];
  // Tomorrow's fajitas use it all.
  expect(stockMatches({ ...base, days, pantry }).find((o) => o.id === 'fajitas')).toBeUndefined();
  // Picking for the fajitas day itself: its own dinner is left out, its stock counts.
  const own = stockMatches({ ...base, days, day: 1, current: 'fajitas', pantry });
  expect(own.find((o) => o.id === 'fajitas')).toBeUndefined();
  expect(own.length).toBeGreaterThan(0);
  // Search narrows it.
  expect(stockMatches({ ...base, pantry, query: 'halloumi' }).map((o) => o.id)).toEqual(['halloumi']);
});
