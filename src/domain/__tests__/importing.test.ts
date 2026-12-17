import {
  amountFor,
  draftFromImport,
  matchIngredient,
  parseLine,
  timeLabel,
  unmatchedLine,
  urlProblem,
  URL_EMPTY,
  URL_INVALID,
  type RawRecipe,
} from '@/domain';
import { CAT } from '@/domain/seed/prototype';

const match = (line: string) => {
  const m = matchIngredient(parseLine(line).rest, CAT);
  return m && m.confidence >= 0.6 ? m.k : null;
};

test('the link check (prototype)', () => {
  expect(urlProblem('')).toBe(URL_EMPTY);
  expect(urlProblem('   ')).toBe(URL_EMPTY);
  expect(urlProblem('bbcgoodfood.com/recipes/katsu')).toBe(URL_INVALID);
  expect(urlProblem('https://localhost')).toBe(URL_INVALID);
  expect(urlProblem(' https://www.bbcgoodfood.com/recipes/katsu ')).toBeNull();
  expect(URL_INVALID).toBe('That doesn’t look like a link. It should start with https://');
});

describe('amounts at the start of a line', () => {
  test.each([
    ['500g beef mince', 500, 'g', 'beef mince'],
    ['500 g lean beef mince', 500, 'g', 'lean beef mince'],
    ['1kg Maris Piper potatoes', 1, 'kg', 'Maris Piper potatoes'],
    ['2 x 400g tins chopped tomatoes', 2, 'tins', 'chopped tomatoes'],
    ['400g tin chopped tomatoes', 1, 'tins', 'chopped tomatoes'],
    ['1½ tbsp Thai green curry paste', 1.5, 'tbsp', 'Thai green curry paste'],
    ['1 1/2 tsp salt', 1.5, 'tsp', 'salt'],
    ['2-3 garlic cloves, crushed', 2, null, 'garlic cloves, crushed'],
    ['3 cloves of garlic', 3, 'cloves', 'garlic'],
    ['½ lime, juiced', 0.5, null, 'lime, juiced'],
    ['salt and black pepper', null, null, 'salt and black pepper'],
  ])('%s', (line, qty, unit, rest) => {
    expect(parseLine(line)).toEqual({ qty, unit, rest });
  });
});

describe('matching to the catalogue', () => {
  test.each([
    ['500g lean beef mince', 'mince'],
    ['400g chicken thighs, boneless and skinless', 'chicken'],
    ['2 x 400g tins chopped tomatoes', 'tomatoes'],
    ['1 onion, finely chopped', 'onion'],
    ['1 red onion, sliced', 'onion'],
    ['2 garlic cloves, crushed', 'garlic'],
    ['1 tbsp Thai green curry paste', 'paste'],
    ['500ml chicken stock', 'stock'],
    ['2 salmon fillets', 'salmon'],
    ['8 flour tortillas', 'tortillas'],
    ['200g basmati rice', 'rice'],
    ['100g crème fraîche', 'cremefraiche'],
    ['1 leek, sliced', 'leek'],
  ])('%s → %s', (line, k) => {
    expect(match(line)).toBe(k);
  });

  test.each(['2 spring onions', 'salt and black pepper', '1 tbsp olive oil', '2 sweet potatoes', '1 tbsp tomato paste', '1 tsp ground cumin', '500ml vegetable stock', '2 chicken breasts'])(
    '%s is left for the cook',
    (line) => {
      expect(match(line)).toBeNull();
    },
  );

  test('a label word missing lowers the confidence', () => {
    expect(matchIngredient('potatoes', CAT)!.confidence).toBe(0.6);
    expect(matchIngredient('baby potatoes', CAT)).toEqual({ k: 'potatoes', confidence: 1 });
  });
});

test('amounts in the catalogue’s unit, or the starting amount', () => {
  expect(amountFor({ qty: 1, unit: 'kg' }, CAT.mash!)).toBe(1000);
  expect(amountFor({ qty: 2, unit: 'tins' }, CAT.tomatoes!)).toBe(2);
  expect(amountFor({ qty: 1.5, unit: 'tbsp' }, CAT.paste!)).toBe(1);
  expect(amountFor({ qty: 3, unit: null }, CAT.carrots!)).toBe(Math.min(CAT.carrots!.pack, 200));
  expect(amountFor({ qty: 0.3, unit: null }, CAT.lime!)).toBe(0.5);
  expect(amountFor({ qty: null, unit: null }, CAT.garlic!)).toBe(1);
});

test('time labels as the recipes write them', () => {
  expect(timeLabel(40)).toBe('40 min');
  expect(timeLabel(60)).toBe('1 hr');
  expect(timeLabel(75)).toBe('1 hr 15');
  expect(timeLabel(null)).toBe('');
});

test('an imported recipe becomes an unsaved draft; unmatched lines are listed', () => {
  const raw: RawRecipe = {
    name: ' Chicken katsu curry ',
    servings: 4,
    minutes: 40,
    url: 'https://example.com/katsu',
    ingredients: [
      { text: '4 chicken thighs, boneless' },
      { text: '80g panko breadcrumbs' },
      { text: '1 jar katsu curry sauce' },
      { text: '300g basmati rice' },
      { text: '2 tbsp mirin' },
      { text: '1 onion' },
      { text: '1 more onion' },
    ],
    steps: ['Coat the chicken.', 'Bake.'],
  };
  const { draft, unmatched, matched } = draftFromImport(raw, CAT, 'link');
  expect(draft).toEqual({
    id: null,
    name: 'Chicken katsu curry',
    time: '40 min',
    base: 4,
    source: 'imported',
    sourceUrl: 'https://example.com/katsu',
    ings: [
      { k: 'chicken', q: 200 },
      { k: 'panko', q: 80 },
      { k: 'katsu', q: 1 },
      { k: 'rice', q: 300 },
      { k: 'onion', q: 2 },
    ],
    steps: ['Coat the chicken.', 'Bake.'],
  });
  expect(unmatched).toEqual(['2 tbsp mirin']);
  expect(matched).toBe(5);
  expect(unmatchedLine(unmatched)).toBe('Not matched: 2 tbsp mirin. Add it with + Add ingredient if you need it.');
  expect(unmatchedLine(['a', 'b'])).toBe('Not matched: a and b. Add them with + Add ingredient if you need them.');
});

test('photo lines come already split', () => {
  const { draft } = draftFromImport(
    { name: 'Leek pie', servings: null, minutes: 60, steps: [], ingredients: [{ text: '2 leeks', name: 'leeks', quantity: 2, unit: null }, { text: '1 sheet puff pastry', name: 'ready-rolled puff pastry', quantity: 1, unit: 'sheet' }] },
    CAT,
    'photo',
  );
  expect(draft.source).toBe('cookbook');
  expect(draft.base).toBe(2);
  expect(draft.ings).toEqual([{ k: 'leek', q: 2 }, { k: 'pastry', q: 1 }]);
});

test('a different product made from a match is left too', () => {
  expect(match('juice of 1 lime')).toBe('lime');
  expect(match('2 tbsp lime juice')).toBeNull();
});
