import { useEffect } from 'react';

import { useRecipes } from '@/recipes/store';

import { AddRecipeSheet } from './AddRecipeSheet';
import { LinkSheet, PhotoSheet } from './ImportSheets';
import { IngredientSheet } from './IngredientSheet';
import { RecipeEditor } from './RecipeEditor';
import { RecipeList } from './RecipeList';
import { UnsavedSheet } from './UnsavedSheet';

/** Recipes tab: the list, or the editor while a draft is open. Sheets sit on top of either. */
export function RecipesScreen() {
  const editing = useRecipes((s) => !!s.draft);
  const load = useRecipes((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      {editing ? <RecipeEditor /> : <RecipeList />}
      <AddRecipeSheet />
      <LinkSheet />
      <PhotoSheet />
      <IngredientSheet />
      <UnsavedSheet />
    </>
  );
}
