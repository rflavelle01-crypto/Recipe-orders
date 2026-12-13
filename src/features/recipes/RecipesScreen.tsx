import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';

// Shell only: the real screen arrives in milestone 3.
export function RecipesScreen() {
  return (
    <Screen header={<Header eyebrow={'Recipes'} title="Recipes" />}>
      <Placeholder milestone={3} />
    </Screen>
  );
}
