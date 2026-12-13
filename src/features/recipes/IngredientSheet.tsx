import { useState } from 'react';
import { View } from 'react-native';

import { useRecipes } from '@/recipes/store';
import { ingredientOptions } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

export function IngredientSheet() {
  const visible = useRecipes((s) => s.sheet === 'ing');
  const { cat, draft, closeSheet, addIngredient } = useRecipes();
  const [query, setQuery] = useState('');
  const options = visible ? ingredientOptions(cat, (draft?.ings ?? []).map((i) => i.k), query) : [];
  const close = () => {
    setQuery('');
    closeSheet();
  };

  return (
    <BottomSheet visible={visible} title="Add ingredient" onClose={close}>
      <View style={{ gap: 8 }}>
        <SearchField value={query} onChange={setQuery} label="Search ingredients" placeholder="Search ingredients" />
        {options.map((o) => (
          <Tap
            key={o.k}
            onPress={() => {
              setQuery('');
              addIngredient(o.k);
            }}
            style={{ minHeight: 52, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
          >
            <Text style={{ fontFamily: font.medium, flexShrink: 1 }}>{o.name}</Text>
            <Text style={{ fontSize: 12, color: colour.muted }}>{o.aisle}</Text>
          </Tap>
        ))}
      </View>
    </BottomSheet>
  );
}
