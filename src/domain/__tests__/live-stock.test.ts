import { freeStock, setStockQty, weekProgress, type Day, type RecipeBook } from '@/domain';

const seed = [
  { k: 'mince', q: 500, note: 'Left after Bolognese' },
  { k: 'penne', q: 250, note: 'Unopened' },
];
const extra = [{ k: 'halloumi', q: 225, note: 'Added by you' }];

describe('live stock (milestone 13)', () => {
  test('a new amount changes only that item, seeded or added', () => {
    expect(setStockQty(seed, extra, 'mince', 300)).toEqual({ stock: [{ ...seed[0], q: 300 }, seed[1]], extra });
    expect(setStockQty(seed, extra, 'halloumi', 100).extra).toEqual([{ ...extra[0], q: 100 }]);
  });

  test('free stock is everything not marked Gone, unanswered included', () => {
    expect(freeStock([...seed, ...extra], { penne: 'gone', mince: 'have' })).toEqual({ mince: 500, halloumi: 225 });
  });
});

describe('dinners cooked', () => {
  const book = { a: { id: 'a', ings: [] }, b: { id: 'b', ings: [] } } as unknown as RecipeBook;
  const days: Day[] = [
    { meal: 'a', serves: 2 },
    { meal: 'b', serves: 2 },
    { meal: 'a', serves: 2 },
  ];
  test('past days count, and so does a dinner marked Cooked', () => {
    expect(weekProgress(days, book, 1).dinnersCooked.value).toBe(1);
    expect(weekProgress(days, book, 1, { 1: true }).dinnersCooked.value).toBe(2);
  });
});
