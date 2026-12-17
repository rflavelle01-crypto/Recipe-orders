export const UNITS = ['g', 'fillets', 'cloves', 'tins', 'jars', 'sheets', 'pots', ''] as const;
export type Unit = (typeof UNITS)[number];

/** Aisle order on the shop list. Regulars always come last. */
export const AISLES = ['Fruit & veg', 'Meat & fish', 'Bakery', 'Dairy & eggs', 'Cupboard'] as const;
export type Aisle = (typeof AISLES)[number];

export type CatalogueItem = {
  label: string;
  unit: Unit;
  aisle: Aisle;
  pack: number;
  packLabel: string;
};

export type RecipeIngredient = { k: string; q: number };

export type RecipeSource = 'house' | 'imported' | 'cookbook';

export type Recipe = {
  id: string;
  name: string;
  time: string;
  base: number;
  source: RecipeSource;
  ings: RecipeIngredient[];
  steps: string[];
};

/** A day in a week. `meal` is a recipe id, 'none' for "No meal needed", or null when empty. */
export type Day = { meal: string | 'none' | null; serves: number };

export type Regular = { k: string; label: string; packLabel: string; on: boolean };

export type StockSeed = { k: string; q: number; note: string };
