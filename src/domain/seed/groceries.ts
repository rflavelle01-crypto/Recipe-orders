/**
 * Everyday UK ingredients beyond the prototype's own (agreed). The database has the same list:
 * migration 20270108000000_more_ingredients.sql, checked against this by groceries.test.ts.
 */
import { packLabelFor, slugOf } from '../ingredient';
import type { Aisle, Catalogue, Unit } from '../types';

/** Name, pack size, and the pack's label where it isn't just its size. */
type Row = [name: string, pack: number, packLabel?: string];

const LIST: [Aisle, Unit, Row[]][] = [
  ['Fruit & veg', '', [
    ['Red onions', 3], ['Spring onions', 8, 'bunch'], ['Shallots', 10, '300g'], ['Aubergines', 1], ['Courgettes', 3], ['Cucumber', 1], ['Avocados', 2], ['Romaine lettuce', 2], ['Iceberg lettuce', 1],
    ['Little Gem lettuce', 2], ['Celery sticks', 8, '1 head'], ['Fennel bulbs', 1], ['Cauliflower', 1], ['Broccoli', 1, '1 head'], ['Savoy cabbage', 1], ['Red cabbage', 1], ['White cabbage', 1], ['Pak choi', 2],
    ['Butternut squash', 1], ['Sweet potatoes', 3], ['Baking potatoes', 4], ['Corn on the cob', 2], ['Red chillies', 3], ['Green chillies', 3], ['Lemongrass stalks', 3], ['Lemons', 1], ['Oranges', 1], ['Apples', 6],
    ['Bramley apples', 1], ['Bananas', 5], ['Pears', 4], ['Mangoes', 1], ['Pineapple', 1], ['Peaches', 4], ['Plums', 6], ['Pomegranate', 1], ['Beef tomatoes', 2], ['Romano peppers', 2],
  ]],
  ['Fruit & veg', 'g', [
    ['Tomatoes', 360, '6 pack'], ['Cherry tomatoes', 330], ['Plum tomatoes', 400], ['Chestnut mushrooms', 250], ['Button mushrooms', 300], ['Portobello mushrooms', 250], ['Shiitake mushrooms', 125],
    ['Parsnips', 500], ['Swede', 600, 'loose'], ['Turnips', 500], ['Celeriac', 700, 'loose'], ['Cooked beetroot', 250], ['Brussels sprouts', 500], ['Kale', 200], ['Spring greens', 500], ['Cavolo nero', 200],
    ['Swiss chard', 200], ['Asparagus', 250], ['Green beans', 220], ['Runner beans', 250], ['Mangetout', 150], ['Sugar snap peas', 150], ['Baby corn', 125], ['Radishes', 240], ['Rocket', 60], ['Watercress', 85],
    ['Mixed salad leaves', 120], ['Beansprouts', 300], ['Stir-fry vegetables', 320], ['Root ginger', 50, 'piece'], ['Frozen peas', 900], ['Frozen sweetcorn', 900], ['Frozen spinach', 900], ['Frozen mixed vegetables', 1000],
    ['Frozen broad beans', 750], ['Edamame beans', 500], ['Oven chips', 1500], ['Basil', 30], ['Coriander', 30], ['Flat-leaf parsley', 30], ['Mint', 30], ['Thyme', 20], ['Rosemary', 20], ['Sage', 20], ['Chives', 20],
    ['Dill', 20], ['Tarragon', 20], ['Strawberries', 400], ['Raspberries', 150], ['Blueberries', 150], ['Blackberries', 150], ['Grapes', 500], ['Cherries', 300], ['Rhubarb', 400],
  ]],
  ['Meat & fish', 'g', [
    ['Chicken breasts', 600], ['Chicken thighs, bone in', 1000], ['Chicken drumsticks', 1000], ['Chicken wings', 1000], ['Chicken legs', 1000], ['Chicken mince', 500], ['Cooked chicken', 200], ['Whole chicken', 1500],
    ['Turkey mince', 500], ['Turkey breast', 400], ['Duck breasts', 350], ['Pork mince', 500], ['Diced pork', 400], ['Pork belly', 500], ['Pork shoulder', 1500], ['Pork tenderloin', 450], ['Pulled pork', 400],
    ['Gammon joint', 750], ['Diced beef', 400], ['Stewing beef', 400], ['Beef brisket', 1000], ['Beef joint', 1000], ['Diced lamb', 400], ['Lamb shoulder', 1000], ['Leg of lamb', 2000], ['Smoked bacon lardons', 200],
    ['Pancetta', 130], ['Parma ham', 80], ['Sliced ham', 120], ['Salami', 80], ['Sliced chorizo', 80], ['Black pudding', 230], ['Lamb liver', 300], ['Raw king prawns', 165], ['Cooked prawns', 150], ['Smoked salmon', 100],
    ['Fish pie mix', 320], ['Squid', 250], ['Mussels', 1000], ['Scallops', 200], ['Crab meat', 100], ['Tofu', 280], ['Vegetarian mince', 300], ['Beef steak strips', 300],
  ]],
  ['Meat & fish', '', [
    ['Pork sausages', 8], ['Chipolatas', 12], ['Vegetarian sausages', 6], ['Smoked back bacon', 8, '8 rashers'], ['Unsmoked back bacon', 8, '8 rashers'], ['Streaky bacon', 12, '12 rashers'], ['Pork chops', 2],
    ['Pork loin steaks', 4], ['Lamb chops', 4], ['Lamb shanks', 2], ['Sirloin steaks', 2], ['Rump steaks', 2], ['Ribeye steaks', 2], ['Beef burgers', 4], ['Meatballs', 12], ['Gammon steaks', 2], ['Chicken kyivs', 2], ['Fish fingers', 10], ['Fishcakes', 2],
  ]],
  ['Meat & fish', 'fillets', [['Cod fillets', 2], ['Haddock fillets', 2], ['Smoked haddock fillets', 2], ['Sea bass fillets', 2], ['Mackerel fillets', 2], ['Trout fillets', 2], ['Tuna steaks', 2, '2 steaks'], ['Plaice fillets', 2]]],
  ['Bakery', '', [
    ['White bread', 20, '800g loaf'], ['Wholemeal bread', 20, '800g loaf'], ['Sourdough bread', 12, 'loaf'], ['Ciabatta', 1], ['Baguette', 1], ['Garlic bread', 2], ['Burger buns', 4], ['Brioche buns', 4], ['Hot dog rolls', 6],
    ['Bread rolls', 6], ['Bagels', 5], ['Pitta breads', 6], ['Naan breads', 2], ['Flatbreads', 4], ['Crumpets', 6], ['English muffins', 4], ['Croissants', 4], ['Corn tortillas', 8], ['Taco shells', 12], ['Pizza bases', 2],
  ]],
  ['Dairy & eggs', 'ml', [
    ['Double cream', 300], ['Single cream', 300], ['Whipping cream', 300], ['Semi-skimmed milk', 2272, '4 pints'], ['Whole milk', 2272, '4 pints'], ['Skimmed milk', 2272, '4 pints'], ['Buttermilk', 300], ['Oat milk', 1000], ['Almond milk', 1000], ['Fresh custard', 500],
  ]],
  ['Dairy & eggs', 'g', [
    ['Clotted cream', 227], ['Butter', 250], ['Unsalted butter', 250], ['Spreadable butter', 500], ['Greek yoghurt', 500], ['Natural yoghurt', 500], ['Cream cheese', 200], ['Cottage cheese', 300], ['Mascarpone', 250], ['Ricotta', 250],
    ['Mozzarella', 125], ['Grated mozzarella', 250], ['Parmesan', 200], ['Feta', 200], ['Goat’s cheese', 125], ['Blue cheese', 150], ['Stilton', 200], ['Brie', 200], ['Camembert', 250], ['Gruyère', 150], ['Red Leicester', 400],
    ['Paneer', 225], ['Burrata', 150], ['Shortcrust pastry', 500], ['Lard', 250], ['Suet', 200], ['Fresh gnocchi', 500], ['Fresh tagliatelle', 400], ['Fresh tortellini', 300], ['Hummus', 200],
  ]],
  ['Dairy & eggs', '', [['Eggs', 6]]],
  ['Dairy & eggs', 'sheets', [['Filo pastry', 7, '270g']]],
  ['Cupboard', 'tins', [
    ['Plum tomatoes, tinned', 1, '400g tin'], ['Chickpeas', 1, '400g tin'], ['Butter beans', 1, '400g tin'], ['Cannellini beans', 1, '400g tin'], ['Black beans', 1, '400g tin'], ['Borlotti beans', 1, '400g tin'], ['Mixed beans', 1, '400g tin'],
    ['Baked beans', 1, '400g tin'], ['Cooked lentils', 1, '400g tin'], ['Sweetcorn', 1, '200g tin'], ['Tuna chunks', 1, '145g tin'], ['Sardines', 1, '120g tin'], ['Coconut cream', 1, '160ml tin'], ['Condensed milk', 1, '397g tin'],
    ['Evaporated milk', 1, '410g tin'], ['Water chestnuts', 1, '225g tin'], ['Bamboo shoots', 1, '225g tin'], ['Jackfruit', 1, '400g tin'], ['Pineapple chunks', 1, '435g tin'],
  ]],
  ['Cupboard', 'pots', [['Vegetable stock pots', 4], ['Beef stock pots', 4], ['Fish stock pots', 4], ['Lamb stock pots', 4], ['Gravy pots', 4]]],
  ['Cupboard', 'jars', [
    ['Red Thai curry paste', 1], ['Tikka masala paste', 1], ['Korma paste', 1], ['Madras paste', 1], ['Tomato pasta sauce', 1], ['Green pesto', 1], ['Red pesto', 1], ['Roasted red peppers', 1], ['Sun-dried tomatoes', 1], ['Artichoke hearts', 1],
    ['Cranberry sauce', 1], ['Mint sauce', 1], ['Apple sauce', 1],
  ]],
  ['Cupboard', 'ml', [
    ['Olive oil', 500], ['Extra virgin olive oil', 500], ['Vegetable oil', 1000], ['Sunflower oil', 1000], ['Rapeseed oil', 500], ['Coconut oil', 300], ['Sesame oil', 250], ['Dark soy sauce', 150], ['Light soy sauce', 150], ['Soy sauce', 150],
    ['Fish sauce', 200], ['Oyster sauce', 150], ['Hoisin sauce', 250], ['Teriyaki sauce', 250], ['Sweet chilli sauce', 250], ['Sriracha', 250], ['Hot sauce', 150], ['Worcestershire sauce', 150], ['Passata', 500, '500g'], ['Mirin', 150],
    ['White wine vinegar', 350], ['Red wine vinegar', 350], ['Cider vinegar', 350], ['Balsamic vinegar', 250], ['Rice vinegar', 150], ['Malt vinegar', 350], ['White wine', 750], ['Red wine', 750], ['Shaoxing rice wine', 150], ['Lemon juice', 250],
    ['Lime juice', 250], ['Maple syrup', 250], ['Vanilla extract', 38], ['Salad cream', 425], ['Cider', 500], ['Ale', 500],
  ]],
  ['Cupboard', 'g', [
    ['Fusilli', 500], ['Tagliatelle', 500], ['Linguine', 500], ['Macaroni', 500], ['Rigatoni', 500], ['Farfalle', 500], ['Orzo', 500], ['Conchiglie', 500], ['Medium egg noodles', 250], ['Rice noodles', 250], ['Udon noodles', 300], ['Ramen noodles', 250],
    ['Long grain rice', 1000], ['Brown rice', 1000], ['Jasmine rice', 1000], ['Arborio risotto rice', 500], ['Pudding rice', 500], ['Couscous', 500], ['Giant couscous', 300], ['Bulgur wheat', 500], ['Quinoa', 300], ['Pearl barley', 500],
    ['Polenta', 500], ['Red lentils', 500], ['Green lentils', 500], ['Puy lentils', 250], ['Yellow split peas', 500], ['Porridge oats', 1000], ['Plain flour', 1500], ['Self-raising flour', 1500], ['Strong white bread flour', 1500],
    ['Wholemeal flour', 1500], ['Gram flour', 1000], ['Cornflour', 250], ['Breadcrumbs', 175], ['Caster sugar', 500], ['Granulated sugar', 1000], ['Icing sugar', 500], ['Soft light brown sugar', 500], ['Soft dark brown sugar', 500],
    ['Demerara sugar', 500], ['Baking powder', 170], ['Bicarbonate of soda', 200], ['Dried yeast', 56, '8 sachets'], ['Cocoa powder', 250], ['Dark chocolate', 100], ['Milk chocolate', 100], ['White chocolate', 100], ['Ground almonds', 150],
    ['Flaked almonds', 100], ['Almonds', 150], ['Cashew nuts', 150], ['Peanuts', 200], ['Walnuts', 100], ['Pecans', 100], ['Hazelnuts', 100], ['Pistachios', 100], ['Pine nuts', 100], ['Sesame seeds', 100], ['Sunflower seeds', 150], ['Pumpkin seeds', 150],
    ['Chia seeds', 150], ['Desiccated coconut', 200], ['Sultanas', 500], ['Raisins', 500], ['Dried apricots', 250], ['Dates', 200], ['Dried cranberries', 100], ['Honey', 340], ['Golden syrup', 454], ['Black treacle', 454], ['Marmalade', 454],
    ['Strawberry jam', 454], ['Raspberry jam', 454], ['Peanut butter', 340], ['Tahini', 300], ['Tomato purée', 200], ['Harissa paste', 90], ['Chipotle paste', 90], ['Gochujang', 200], ['Miso paste', 100], ['Tamarind paste', 200], ['Curry paste', 280],
    ['Tomato ketchup', 460], ['Mayonnaise', 500], ['Dijon mustard', 185], ['English mustard', 170], ['Wholegrain mustard', 185], ['Horseradish sauce', 185], ['Barbecue sauce', 450], ['Brown sauce', 450], ['Mango chutney', 340], ['Caramelised onion chutney', 300],
    ['Sweet pickle', 360], ['Gherkins', 340], ['Pickled jalapeños', 200], ['Kimchi', 300], ['Capers', 190], ['Green olives', 160], ['Black olives', 160], ['Anchovies', 50], ['Gravy granules', 300], ['Sage and onion stuffing', 170],
    ['Table salt', 750], ['Sea salt', 250], ['Black pepper', 50], ['White pepper', 40], ['Black peppercorns', 50], ['Paprika', 45], ['Smoked paprika', 45], ['Cayenne pepper', 40], ['Chilli powder', 45], ['Chilli flakes', 35], ['Ground cumin', 40],
    ['Cumin seeds', 40], ['Ground coriander', 35], ['Coriander seeds', 30], ['Ground turmeric', 45], ['Ground ginger', 35], ['Ground cinnamon', 40], ['Cinnamon sticks', 15], ['Garam masala', 40], ['Medium curry powder', 80], ['Chinese five spice', 35],
    ['Ras el hanout', 45], ['Jerk seasoning', 45], ['Cajun seasoning', 45], ['Fajita seasoning', 35], ['Taco seasoning', 35], ['Italian seasoning', 15], ['Nutmeg', 40], ['Mixed spice', 35], ['Ground allspice', 35], ['Cardamom pods', 25], ['Cloves', 25],
    ['Star anise', 15], ['Fennel seeds', 35], ['Mustard seeds', 50], ['Fenugreek', 35], ['Sumac', 40], ['Za’atar', 40], ['Saffron', 1], ['Garlic granules', 50], ['Onion granules', 50], ['Dried oregano', 15], ['Dried thyme', 15], ['Dried mixed herbs', 15],
    ['Dried basil', 15], ['Dried rosemary', 25], ['Dried sage', 15], ['Dried parsley', 10], ['Dried mint', 15], ['Bay leaves', 5], ['Curry leaves', 5], ['Lime leaves', 5], ['Tortilla chips', 200], ['Prawn crackers', 60], ['Gelatine', 13], ['Nori', 14],
  ]],
];

/** Keys start "g-" so none is one of the prototype's. */
export const GROCERIES: Catalogue = Object.fromEntries(
  LIST.flatMap(([aisle, unit, rows]) => rows.map(([label, pack, packLabel]) => [`g-${slugOf(label)}`, { label, unit, aisle, pack, packLabel: packLabel ?? packLabelFor(unit, pack) }])),
);
