import type { Catalogue, Draft, Recipe } from '@/domain';

export type KitchenData = { cat: Catalogue; recipes: Recipe[] };

/** Where recipes and the ingredient catalogue live: Supabase, or local sample data in preview mode. */
export interface Backend {
  loadKitchen(): Promise<KitchenData>;
  /** Saves a draft (new or existing) and returns the saved recipe. */
  saveRecipe(draft: Draft): Promise<Recipe>;
}
