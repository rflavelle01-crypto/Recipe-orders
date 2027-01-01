export const UNITS = ['g', 'ml', 'fillets', 'cloves', 'tins', 'jars', 'sheets', 'pots', ''] as const;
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

export type Rating = 'favourite' | 'not_again';

export type Recipe = {
  id: string;
  name: string;
  time: string;
  base: number;
  source: RecipeSource;
  ings: RecipeIngredient[];
  steps: string[];
  /** The household's verdict (agreed): favourites are suggested first, "not again" never is. */
  rating?: Rating | null;
};

/** What a day's meal is: a recipe id, 'none' for "No meal needed", or null when empty. */
export type Meal = string | 'none' | null;

/**
 * A day in a plan. `bought`: what an earlier, finished plan already shopped for this date (agreed,
 * milestone 10). Keeping it costs nothing; changing it frees what was bought. `was`: what a
 * confirmed day had before it was first changed (milestone 15), for "Swapped".
 */
export type Day = { meal: Meal; serves: number; bought?: { meal: Meal; serves: number }; was?: Meal };

export type Regular = { k: string; label: string; packLabel: string; on: boolean };

/** Something at home. `useBy`: an ISO date, if one's been set (milestone 18). */
export type StockSeed = { k: string; q: number; note: string; useBy?: string };

export type Catalogue = Record<string, CatalogueItem>;
export type RecipeBook = Record<string, Recipe>;

/** A stock-take answer. Unanswered items have no entry. */
export type StockAnswer = 'have' | 'gone';

/** Amounts at home: stock items marked Have, by ingredient key. */
export type Pantry = Record<string, number>;


/** Plan steps: 0 Stock, 1 Days, 2 Shop, 3 Gaps. */
export type PlanStep = 0 | 1 | 2;
