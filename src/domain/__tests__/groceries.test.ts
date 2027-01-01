import { readFileSync } from 'fs';
import { join } from 'path';

import { checkIngredient, formatQty, ingredientOptions, MATCH_THRESHOLD, amountFor, matchIngredient, newIngredient, parseLine, slugOf, startingQty, stepQty, type Catalogue } from '@/domain';
import { GROCERIES } from '@/domain/seed/groceries';
import { CAT } from '@/domain/seed/prototype';

const ALL: Catalogue = { ...CAT, ...GROCERIES };
const found = (q: string) => ingredientOptions(ALL, [], q).map((o) => o.name);
const match = (line: string) => {
  const m = matchIngredient(parseLine(line).rest, ALL);
  return m && m.confidence >= MATCH_THRESHOLD ? ALL[m.k]!.label : null;
};
const amount = (line: string) => {
  const p = parseLine(line);
  const item = ALL[matchIngredient(p.rest, ALL)!.k]!;
  return formatQty(amountFor(p, item), item.unit);
};

test('the database has the same list', () => {
  const sql = readFileSync(join(__dirname, '../../../supabase/migrations/20270108000000_more_ingredients.sql'), 'utf8');
  const rows = [...sql.matchAll(/^ {2}\(null, '(.*?)', '((?:[^']|'')*)', '(.*?)', '(.*?)', (\d+), '(.*?)'\)/gm)].map((m) => [m[1], { label: m[2]!.replace(/''/g, "'"), unit: m[3], aisle: m[4], pack: Number(m[5]), packLabel: m[6] }]);
  expect(Object.fromEntries(rows)).toEqual(GROCERIES);
});

test('no name is listed twice', () => {
  const names = Object.values(ALL).map((i) => slugOf(i.label));
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  expect(names.length).toBeGreaterThan(400);
});

test.each([
  ['lardons', 'Smoked bacon lardons'],
  ['Fresh cream', 'Double cream'],
  ['creme fraiche', 'Crème fraîche'],
  ['minced beef', 'Beef mince 5% fat'],
  ['eggplant', 'Aubergines'],
  ['yogurt', 'Greek yoghurt'],
  ['tomato paste', 'Tomato purée'],
  ['chopped tomato', 'Chopped tomatoes'],
  ['chilli', 'Red chillies'],
  ['goats cheese', 'Goat’s cheese'],
])('searching %s finds %s', (q, name) => {
  expect(found(q)).toContain(name);
});

test.each([
  ['200g smoked bacon lardons', 'Smoked bacon lardons'], ['150g lardons', 'Smoked bacon lardons'], ['300ml double cream', 'Double cream'], ['100ml single cream', 'Single cream'], ['150ml cream', 'Double cream'],
  ['1 onion, chopped', 'Brown onions'], ['1 red onion', 'Red onions'], ['4 spring onions', 'Spring onions'], ['2 tbsp olive oil', 'Olive oil'], ['1 tbsp vegetable oil', 'Vegetable oil'], ['2 tbsp tomato paste', 'Tomato purée'],
  ['1 tsp ground cumin', 'Ground cumin'], ['1 tsp cumin seeds', 'Cumin seeds'], ['500ml vegetable stock', 'Vegetable stock pots'], ['2 sweet potatoes', 'Sweet potatoes'], ['2 chicken breasts', 'Chicken breasts'], ['400g chicken thighs', 'Chicken thighs, boneless'],
  ['3 large eggs', 'Eggs'], ['250g egg noodles', 'Medium egg noodles'], ['1 tbsp peanut butter', 'Peanut butter'], ['50g butter', 'Butter'], ['50g unsalted butter', 'Unsalted butter'], ['400g tin butter beans', 'Butter beans'], ['2 tbsp soy sauce', 'Soy sauce'],
  ['2 tbsp dark soy sauce', 'Dark soy sauce'], ['1 tbsp red wine vinegar', 'Red wine vinegar'], ['150ml red wine', 'Red wine'], ['2 tbsp plain flour', 'Plain flour'], ['1 tsp chilli powder', 'Chilli powder'], ['1 red chilli', 'Red chillies'],
  ['2 bay leaves', 'Bay leaves'], ['1 bay leaf', 'Bay leaves'], ['400ml coconut milk', 'Coconut milk'], ['100g cheddar cheese, grated', 'Mature cheddar'], ['200g cream cheese', 'Cream cheese'], ['1 tsp dried oregano', 'Dried oregano'],
  ['½ tsp ground black pepper', 'Black pepper'], ['1 red pepper', 'Mixed peppers'], ['400g tin chopped tomatoes', 'Chopped tomatoes'], ['4 tomatoes', 'Tomatoes'], ['250g cherry tomatoes', 'Cherry tomatoes'], ['2 tbsp lemon juice', 'Lemon juice'], ['juice of 1 lemon', 'Lemons'],
  ['200g green beans', 'Green beans'], ['400g can kidney beans', 'Kidney beans'], ['1 tsp smoked paprika', 'Smoked paprika'], ['2 garlic cloves', 'Garlic'], ['1 cinnamon stick', 'Cinnamon sticks'], ['300g risotto rice', 'Arborio risotto rice'], ['1 tbsp mirin', 'Mirin'], ['2 lime leaves', 'Lime leaves'], ['1 tbsp white miso', 'Miso paste'], ['1 more onion', 'Brown onions'],
])('a recipe’s %s is %s', (line, name) => {
  expect(match(line)).toBe(name);
});

test.each(['200ml hazelnut milk', '500g ice cream', '2 tbsp truffle oil', '1 tbsp onion jam'])('%s is left for the cook', (line) => {
  expect(match(line)).toBeNull();
});

test('spoonfuls, pinches and litres become grams and millilitres', () => {
  expect(['2 tbsp olive oil', '1 tsp ground cumin', '300ml double cream', '1.5 litres whole milk', '1 pinch chilli flakes', 'olive oil, for frying', '284ml pot double cream', 'a pinch of sugar', 'flaky sea salt'].map(amount)).toEqual(['30ml', '5g', '300ml', '1½ litres', '1g', '15ml', '284ml', '1g', '5g']);
});

test('small amounts step by 5', () => {
  expect(startingQty('g', 45)).toBe(10);
  expect(stepQty(10, 'g', 1)).toBe(15);
  expect(stepQty(5, 'g', -1)).toBe(5);
  expect(stepQty(50, 'ml', -1)).toBe(45);
  expect(stepQty(48, 'g', 1)).toBe(50);
  expect(stepQty(50, 'g', 1)).toBe(100);
});

test('one of your own', () => {
  const n = newIngredient(' smoked tofu ');
  expect(checkIngredient(n)).toEqual({ item: { label: 'Smoked tofu', unit: '', aisle: 'Fruit & veg', pack: 1, packLabel: 'loose' } });
  expect(checkIngredient({ ...n, unit: 'g', pack: '225' })).toMatchObject({ item: { packLabel: '225g' } });
  expect(checkIngredient({ ...n, name: ' ' })).toMatchObject({ problem: { field: 'name' } });
  for (const pack of ['', '0', '1.5', 'abc']) expect(checkIngredient({ ...n, pack })).toMatchObject({ problem: { field: 'pack' } });
});
