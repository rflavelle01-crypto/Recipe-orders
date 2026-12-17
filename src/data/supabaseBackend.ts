import { useSession } from '@/auth/session';
import { cleanSteps, type Aisle, type Catalogue, type Draft, type Recipe, type RecipeSource, type Unit } from '@/domain';
import { supabase } from '@/lib/supabase';

import type { Backend } from './backend';

type IngredientRow = { id: string; name: string; unit: Unit; aisle: Aisle; pack_size: number; pack_label: string };
type RecipeRow = {
  id: string;
  name: string;
  time_label: string;
  base_servings: number;
  source: RecipeSource;
  recipe_ingredients: { ingredient_id: string; qty: number; position: number }[];
  recipe_steps: { position: number; text: string }[];
};

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Recipes and ingredients are keyed by their database ids. */
export const supabaseBackend: Backend = {
  async loadKitchen() {
    const householdId = useSession.getState().householdId;
    if (!householdId) throw new Error('No household');
    const [ings, recipes] = await Promise.all([
      supabase.from('ingredients').select('id,name,unit,aisle,pack_size,pack_label').returns<IngredientRow[]>(),
      supabase
        .from('recipes')
        .select('id,name,time_label,base_servings,source,recipe_ingredients(ingredient_id,qty,position),recipe_steps(position,text)')
        .eq('household_id', householdId)
        .order('position')
        .returns<RecipeRow[]>(),
    ]);
    if (ings.error) throw ings.error;
    if (recipes.error) throw recipes.error;
    const cat: Catalogue = {};
    for (const i of ings.data) cat[i.id] = { label: i.name, unit: i.unit, aisle: i.aisle, pack: Number(i.pack_size), packLabel: i.pack_label };
    return {
      cat,
      recipes: recipes.data.map((r) => ({
        id: r.id,
        name: r.name,
        time: r.time_label,
        base: r.base_servings,
        source: r.source,
        ings: [...r.recipe_ingredients].sort(byPosition).map((x) => ({ k: x.ingredient_id, q: Number(x.qty) })),
        steps: [...r.recipe_steps].sort(byPosition).map((x) => x.text),
      })),
    };
  },

  async saveRecipe(draft: Draft): Promise<Recipe> {
    const steps = cleanSteps(draft.steps);
    const { data, error } = await supabase.rpc('save_recipe', {
      p_recipe: {
        id: draft.id,
        name: draft.name,
        time_label: draft.time,
        base_servings: draft.base,
        source: draft.source,
        ingredients: draft.ings.map((i) => ({ ingredient_id: i.k, qty: i.q })),
        steps,
      },
    });
    if (error) throw error;
    return { ...draft, id: data as string, name: draft.name.trim(), steps };
  },
};
