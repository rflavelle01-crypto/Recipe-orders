/** Seeding the stock take from the week before (spec section 9, agreed rule). */
import { boughtAmounts, leftoverStock, recipeBook, shoppingList, type Day, type Regular } from '..';
import { CAT, MEALS } from '../seed/prototype';

const book = recipeBook(MEALS);
const days: Day[] = [
  { meal: 'fajitas', serves: 2 },
  { meal: 'thai', serves: 2 },
  { meal: 'none', serves: 2 },
  { meal: null, serves: 2 },
  { meal: null, serves: 2 },
  { meal: null, serves: 2 },
  { meal: null, serves: 2 },
];
const regulars: Regular[] = [{ k: 'milk', label: 'Semi-skimmed milk', packLabel: '4 pints', on: true }];

describe('boughtAmounts', () => {
  const list = shoppingList({ days, book, cat: CAT, pantry: {}, carry: [], regulars, regularsOn: { milk: true } });

  it('counts whole packs of ticked items and leaves regulars out', () => {
    const ticked = Object.fromEntries(list.map((i) => [i.key, true]));
    const bought = boughtAmounts(list, ticked, {}, CAT);
    expect(bought.chicken).toBe(1000); // 750g needed → 2 × 500g
    expect(bought.tortillas).toBe(8);
    expect(bought).not.toHaveProperty('rg_milk');
  });

  it('skips items left unticked unless they were topped up later', () => {
    const bought = boughtAmounts(list, { chicken: true }, { coconut: true }, CAT);
    expect(Object.keys(bought).sort()).toEqual(['chicken', 'coconut']);
  });
});

describe('leftoverStock', () => {
  it('lists what is left after the dinners, naming the last dinner that used it', () => {
    const rows = leftoverStock({ days, book, cat: CAT, pantry: { sourcream: 150 }, bought: { chicken: 1000, tortillas: 8, pepper: 3, sourcream: 0 } });
    expect(rows).toEqual([
      { k: 'chicken', q: 250, note: 'Left after Thai green curry' },
      { k: 'tortillas', q: 2, note: 'Left after Chicken fajitas' },
    ]);
  });

  it('keeps stock no dinner used', () => {
    expect(leftoverStock({ days, book, cat: CAT, pantry: { halloumi: 250 }, bought: {} })).toEqual([{ k: 'halloumi', q: 250, note: 'Not used by any dinner' }]);
  });

  it('starts empty with nothing at home or bought (the first week)', () => {
    expect(leftoverStock({ days, book, cat: CAT, pantry: {}, bought: {} })).toEqual([]);
  });

  it('rounds down and drops scraps under 1% of a pack', () => {
    const one: Day[] = [{ meal: 'thai', serves: 3 }, ...days.slice(1).map(() => ({ meal: null, serves: 2 }))];
    // Thai for 3: 525g chicken, 0.75 jar paste.
    const rows = leftoverStock({ days: one, book, cat: CAT, pantry: {}, bought: { chicken: 537.6, paste: 1, rice: 226 } });
    expect(rows).toEqual([
      { k: 'chicken', q: 12, note: 'Left after Thai green curry' },
      // 1 − 0.75 jar rounds down to 0: not listed. Rice: 226 − 225 = 1g, under 1% of 1kg: not listed.
    ]);
  });

  it('orders rows by aisle, then name', () => {
    const rows = leftoverStock({ days: days.map(() => ({ meal: null, serves: 2 })), book, cat: CAT, pantry: { penne: 500, chorizo: 225, spinach: 200 }, bought: {} });
    expect(rows.map((r) => r.k)).toEqual(['spinach', 'chorizo', 'penne']);
  });
});
