import { useState } from 'react';
import { View } from 'react-native';

import { ingredientOptions, newIngredient, sameName, type Catalogue, type NewIngredient } from '@/domain';
import { useRecipes } from '@/recipes/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { NewIngredientForm } from './NewIngredientForm';

type Props = {
  visible: boolean;
  /** "Add ingredient" (recipe editor) or "Add to stock take". */
  title: string;
  cat: Catalogue;
  /** Ingredients already listed: not offered again. */
  taken: Iterable<string>;
  onPick: (k: string) => void;
  onClose: () => void;
};

/** As many as are worth scrolling through: typing finds the rest. */
const MOST = 30;

/** The ingredient search sheet, shared by the recipe editor and the stock take. */
export function IngredientSearchSheet({ visible, title, cat, taken, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<NewIngredient | null>(null);
  const create = useRecipes((s) => s.createIngredient);
  const typed = query.trim();
  const options = visible && !adding ? ingredientOptions(cat, taken, query) : [];
  const clear = () => {
    setQuery('');
    setAdding(null);
  };
  const pick = (k: string) => {
    clear();
    onPick(k);
  };
  const close = () => {
    clear();
    onClose();
  };
  const row = { minHeight: 52, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 } as const;

  return (
    <BottomSheet visible={visible} title={adding ? 'New ingredient' : title} onClose={close}>
      {adding ? (
        <NewIngredientForm
          value={adding}
          onChange={setAdding}
          onBack={() => setAdding(null)}
          onAdd={async (item) => {
            // Already listed under that name: use it.
            const k = sameName(cat, item.label) ?? (await create(item));
            if (!k) return false;
            if ([...taken].includes(k)) close();
            else pick(k);
            return true;
          }}
        />
      ) : (
        <View style={{ gap: 8 }}>
          <SearchField value={query} onChange={setQuery} label="Search ingredients" placeholder="Search ingredients" />
          {options.slice(0, MOST).map((o) => (
            <Tap key={o.k} onPress={() => pick(o.k)} style={row}>
              <Text style={{ fontFamily: font.medium, flexShrink: 1 }}>{o.name}</Text>
              <Text style={{ fontSize: 13, color: colour.muted }}>{o.aisle}</Text>
            </Tap>
          ))}
          {!typed && options.length > MOST ? <Text style={{ fontSize: 13, color: colour.muted }}>{`Type to search all ${options.length}.`}</Text> : null}
          {typed && !sameName(cat, typed) ? (
            <Tap onPress={() => setAdding(newIngredient(typed))} style={[row, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colour.outline }]}>
              <Text style={{ fontFamily: font.semibold, color: colour.primary, flexShrink: 1 }}>{`+ Add “${typed}”`}</Text>
            </Tap>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}
