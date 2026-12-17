import type { RawRecipe } from '@/domain';
import { LINK_RECIPE, PHOTO_RECIPE } from '@/domain/seed/prototype';

/**
 * The prototype's imports, written as a recipe page and a cookbook photo would give them, so the
 * preview runs them through the same matching as real imports and lands on the prototype's drafts.
 */
export const DEMO_LINK_IMPORT: RawRecipe = {
  name: LINK_RECIPE.name,
  servings: 2,
  minutes: 40,
  url: 'https://www.bbcgoodfood.com/recipes/chicken-katsu-curry',
  ingredients: ['300g chicken thighs, boneless', '80g panko breadcrumbs', '1 jar katsu curry sauce', '150g basmati rice', '100g carrots', '1 brown onion'].map((text) => ({ text })),
  steps: [...LINK_RECIPE.steps],
};

export const DEMO_PHOTO_IMPORT: RawRecipe = {
  name: PHOTO_RECIPE.name,
  servings: 4,
  minutes: 60,
  ingredients: [
    { text: '600g chicken thighs', name: 'chicken thighs', quantity: 600, unit: 'g' },
    { text: '2 leeks, sliced', name: 'leeks', quantity: 2, unit: null },
    { text: '200g crème fraîche', name: 'crème fraîche', quantity: 200, unit: 'g' },
    { text: '1 chicken stock pot', name: 'chicken stock pot', quantity: 1, unit: null },
    { text: '1 sheet ready-rolled puff pastry', name: 'ready-rolled puff pastry', quantity: 1, unit: 'sheet' },
  ],
  steps: [...PHOTO_RECIPE.steps],
};
