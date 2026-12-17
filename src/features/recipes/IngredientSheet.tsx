import { IngredientSearchSheet } from '@/features/shared/IngredientSearchSheet';
import { useRecipes } from '@/recipes/store';

export function IngredientSheet() {
  const visible = useRecipes((s) => s.sheet === 'ing');
  const { cat, draft, closeSheet, addIngredient } = useRecipes();
  return (
    <IngredientSearchSheet
      visible={visible}
      title="Add ingredient"
      cat={cat}
      taken={(draft?.ings ?? []).map((i) => i.k)}
      onPick={addIngredient}
      onClose={closeSheet}
    />
  );
}
