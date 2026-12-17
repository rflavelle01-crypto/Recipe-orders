// Seed data copied from the prototype (docs/design/meal-planner-design.dc.html).
// Single source for the database starter content and for domain test fixtures.
// Do not edit by hand; change the prototype first.
import type { CatalogueItem, Day, Recipe, Regular, StockSeed } from '../types';

export const CAT: Record<string, CatalogueItem> = {
  chicken: { label: 'Chicken thighs, boneless', unit: 'g', aisle: 'Meat & fish', pack: 500, packLabel: '500g' },
  mince: { label: 'Beef mince 5% fat', unit: 'g', aisle: 'Meat & fish', pack: 500, packLabel: '500g' },
  lamb: { label: 'Lamb mince', unit: 'g', aisle: 'Meat & fish', pack: 500, packLabel: '500g' },
  salmon: { label: 'Salmon fillets', unit: 'fillets', aisle: 'Meat & fish', pack: 2, packLabel: '2 fillets' },
  chorizo: { label: 'Chorizo ring', unit: 'g', aisle: 'Meat & fish', pack: 225, packLabel: '225g' },
  onion: { label: 'Brown onions', unit: '', aisle: 'Fruit & veg', pack: 3, packLabel: '3 pack' },
  pepper: { label: 'Mixed peppers', unit: '', aisle: 'Fruit & veg', pack: 3, packLabel: '3 pack' },
  garlic: { label: 'Garlic', unit: 'cloves', aisle: 'Fruit & veg', pack: 10, packLabel: 'bulb' },
  carrots: { label: 'Carrots', unit: 'g', aisle: 'Fruit & veg', pack: 1000, packLabel: '1kg' },
  leek: { label: 'Leeks', unit: '', aisle: 'Fruit & veg', pack: 2, packLabel: '2 pack' },
  spinach: { label: 'Baby spinach', unit: 'g', aisle: 'Fruit & veg', pack: 200, packLabel: '200g' },
  potatoes: { label: 'Baby potatoes', unit: 'g', aisle: 'Fruit & veg', pack: 1000, packLabel: '1kg' },
  mash: { label: 'Maris Piper potatoes', unit: 'g', aisle: 'Fruit & veg', pack: 2000, packLabel: '2kg' },
  broccoli: { label: 'Tenderstem broccoli', unit: 'g', aisle: 'Fruit & veg', pack: 200, packLabel: '200g' },
  lime: { label: 'Limes', unit: '', aisle: 'Fruit & veg', pack: 1, packLabel: 'loose' },
  tortillas: { label: 'Tortilla wraps', unit: '', aisle: 'Bakery', pack: 8, packLabel: '8 pack' },
  sourcream: { label: 'Soured cream', unit: 'g', aisle: 'Dairy & eggs', pack: 300, packLabel: '300g' },
  cremefraiche: { label: 'Crème fraîche', unit: 'g', aisle: 'Dairy & eggs', pack: 200, packLabel: '200g' },
  cheese: { label: 'Mature cheddar', unit: 'g', aisle: 'Dairy & eggs', pack: 400, packLabel: '400g' },
  halloumi: { label: 'Halloumi', unit: 'g', aisle: 'Dairy & eggs', pack: 225, packLabel: '225g' },
  pastry: { label: 'Ready-rolled puff pastry', unit: 'sheets', aisle: 'Dairy & eggs', pack: 1, packLabel: '320g sheet' },
  tomatoes: { label: 'Chopped tomatoes', unit: 'tins', aisle: 'Cupboard', pack: 1, packLabel: '400g tin' },
  beans: { label: 'Kidney beans', unit: 'tins', aisle: 'Cupboard', pack: 1, packLabel: '400g tin' },
  coconut: { label: 'Coconut milk', unit: 'tins', aisle: 'Cupboard', pack: 1, packLabel: '400ml tin' },
  pasta: { label: 'Spaghetti', unit: 'g', aisle: 'Cupboard', pack: 500, packLabel: '500g' },
  penne: { label: 'Penne', unit: 'g', aisle: 'Cupboard', pack: 500, packLabel: '500g' },
  rice: { label: 'Basmati rice', unit: 'g', aisle: 'Cupboard', pack: 1000, packLabel: '1kg' },
  paste: { label: 'Thai green curry paste', unit: 'jars', aisle: 'Cupboard', pack: 1, packLabel: 'jar' },
  panko: { label: 'Panko breadcrumbs', unit: 'g', aisle: 'Cupboard', pack: 200, packLabel: '200g' },
  katsu: { label: 'Katsu curry sauce', unit: 'jars', aisle: 'Cupboard', pack: 1, packLabel: 'jar' },
  stock: { label: 'Chicken stock pots', unit: 'pots', aisle: 'Cupboard', pack: 4, packLabel: '4 pack' }
};

export const MEALS: Recipe[] = [
  { id: 'fajitas', name: 'Chicken fajitas', time: '25 min', base: 2, source: 'house', ings: [ { k: 'chicken', q: 400 }, { k: 'pepper', q: 2 }, { k: 'onion', q: 1 }, { k: 'tortillas', q: 6 }, { k: 'sourcream', q: 150 }, { k: 'lime', q: 1 } ],
    steps: ['Slice the chicken, peppers and onion into strips.', 'Fry the chicken in a hot pan for 6–8 minutes until cooked through.', 'Add the peppers and onion and cook for 5 minutes more.', 'Squeeze over the lime and warm the wraps.', 'Serve with soured cream.'] },
  { id: 'thai', name: 'Thai green curry', time: '30 min', base: 2, source: 'house', ings: [ { k: 'chicken', q: 350 }, { k: 'coconut', q: 1 }, { k: 'paste', q: 0.5 }, { k: 'rice', q: 150 }, { k: 'pepper', q: 1 }, { k: 'lime', q: 1 } ],
    steps: ['Slice the chicken and pepper.', 'Fry the curry paste for 1 minute, add the chicken and cook for 5 minutes.', 'Pour in the coconut milk, add the pepper and simmer for 15 minutes.', 'Cook the rice while it simmers.', 'Finish with a squeeze of lime.'] },
  { id: 'salmon', name: 'Salmon & potato traybake', time: '35 min', base: 2, source: 'house', ings: [ { k: 'salmon', q: 2 }, { k: 'potatoes', q: 400 }, { k: 'broccoli', q: 200 }, { k: 'lime', q: 1 } ],
    steps: ['Heat the oven to 200°C (180°C fan).', 'Halve the potatoes, toss in oil and roast for 20 minutes.', 'Add the salmon and broccoli and roast for 12–15 minutes more.', 'Squeeze over the lime to serve.'] },
  { id: 'bolognese', name: 'Spaghetti bolognese', time: '40 min', base: 2, source: 'house', ings: [ { k: 'mince', q: 500 }, { k: 'onion', q: 1 }, { k: 'garlic', q: 2 }, { k: 'tomatoes', q: 2 }, { k: 'carrots', q: 150 }, { k: 'pasta', q: 200 } ],
    steps: ['Finely chop the onion, carrot and garlic and soften for 8 minutes.', 'Add the mince and brown it all over.', 'Add the tomatoes and simmer for 25 minutes.', 'Cook the spaghetti and serve with the sauce.'] },
  { id: 'chilli', name: 'Veggie bean chilli', time: '35 min', base: 2, source: 'imported', ings: [ { k: 'beans', q: 2 }, { k: 'tomatoes', q: 2 }, { k: 'onion', q: 1 }, { k: 'pepper', q: 2 }, { k: 'garlic', q: 3 }, { k: 'rice', q: 150 }, { k: 'sourcream', q: 100 } ],
    steps: ['Soften the onion, pepper and garlic for 8 minutes.', 'Add the tomatoes and drained beans and simmer for 20 minutes.', 'Cook the rice.', 'Serve with a spoon of soured cream.'] },
  { id: 'chorizo', name: 'Chicken & chorizo pasta', time: '25 min', base: 2, source: 'imported', ings: [ { k: 'chicken', q: 300 }, { k: 'chorizo', q: 100 }, { k: 'penne', q: 200 }, { k: 'tomatoes', q: 1 }, { k: 'spinach', q: 100 }, { k: 'garlic', q: 2 } ],
    steps: ['Slice the chorizo and chicken and fry for 8 minutes.', 'Add the garlic and tomatoes and simmer for 10 minutes.', 'Cook the penne.', 'Stir the pasta and spinach into the sauce until the spinach wilts.'] },
  { id: 'halloumi', name: 'Halloumi wraps', time: '15 min', base: 2, source: 'house', ings: [ { k: 'halloumi', q: 225 }, { k: 'pepper', q: 1 }, { k: 'tortillas', q: 4 }, { k: 'spinach', q: 50 }, { k: 'lime', q: 1 } ],
    steps: ['Slice the halloumi and pepper.', 'Griddle them for about 3 minutes each side.', 'Fill the wraps with spinach, halloumi and pepper, and squeeze over lime.'] },
  { id: 'shepherds', name: "Shepherd's pie", time: '1 hr 15', base: 4, source: 'cookbook', ings: [ { k: 'lamb', q: 500 }, { k: 'onion', q: 1 }, { k: 'carrots', q: 200 }, { k: 'mash', q: 1000 }, { k: 'cheese', q: 60 } ],
    steps: ['Boil the potatoes for 15 minutes, then mash with the cheese.', 'Soften the onion and carrot, then brown the lamb.', 'Simmer for 15 minutes and spoon into a dish.', 'Top with the mash and bake at 200°C for 25–30 minutes.'] }
];

/** The household's usual week, Monday first. */
export const USUAL: Day[] = [ { meal: 'fajitas', serves: 2 }, { meal: 'thai', serves: 2 }, { meal: 'salmon', serves: 2 }, { meal: 'bolognese', serves: 2 }, { meal: 'none', serves: 2 }, { meal: 'chorizo', serves: 2 }, { meal: 'shepherds', serves: 4 } ];

/** The preview's stock-take rows (real households seed from last week's leftovers: see `leftoverStock`). */
export const LEFTOVERS: StockSeed[] = [
  { k: 'chorizo', q: 225, note: 'Unopened · pasta was skipped' },
  { k: 'penne', q: 500, note: 'Unopened · pasta was skipped' },
  { k: 'spinach', q: 200, note: 'Use by Tuesday' },
  { k: 'sourcream', q: 150, note: 'Opened · use within 3 days' },
  { k: 'tortillas', q: 2, note: 'Left in the pack' }
];

export const REGULARS: Regular[] = [
  { k: 'milk', label: 'Semi-skimmed milk', packLabel: '4 pints', on: true },
  { k: 'bread', label: 'Wholemeal bread', packLabel: '800g', on: true },
  { k: 'eggs', label: 'Free-range eggs', packLabel: '12 pack', on: true },
  { k: 'loo', label: 'Toilet roll', packLabel: '9 pack', on: false },
  { k: 'washup', label: 'Washing-up liquid', packLabel: '450ml', on: false },
  { k: 'bins', label: 'Bin bags', packLabel: '20 pack', on: false }
];

/** What the prototype's link import returns (fixture only). */
export const LINK_RECIPE: Omit<Recipe, 'id'> = { name: 'Chicken katsu curry', time: '40 min', base: 2, source: 'imported', ings: [ { k: 'chicken', q: 300 }, { k: 'panko', q: 80 }, { k: 'katsu', q: 1 }, { k: 'rice', q: 150 }, { k: 'carrots', q: 100 }, { k: 'onion', q: 1 } ],
  steps: ['Coat the chicken in panko and bake at 200°C for 20 minutes.', 'Soften the onion and carrot, add the katsu sauce and simmer.', 'Cook the rice.', 'Slice the chicken and serve with the sauce.'] };

/** What the prototype's photo import returns (fixture only). */
export const PHOTO_RECIPE: Omit<Recipe, 'id'> = { name: 'Chicken & leek pie', time: '1 hr', base: 4, source: 'cookbook', ings: [ { k: 'chicken', q: 600 }, { k: 'leek', q: 2 }, { k: 'cremefraiche', q: 200 }, { k: 'stock', q: 1 }, { k: 'pastry', q: 1 } ],
  steps: ['Brown the chicken and soften the leeks.', 'Add the stock and crème fraîche and simmer for 10 minutes.', 'Pour into a dish and top with the pastry.', 'Bake at 200°C for 25 minutes until golden.'] };
