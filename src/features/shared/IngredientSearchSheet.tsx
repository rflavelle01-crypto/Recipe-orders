import { useState } from 'react';
import { View } from 'react-native';

import { ingredientOptions, type Catalogue } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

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

/** The ingredient search sheet, shared by the recipe editor and the stock take. */
export function IngredientSearchSheet({ visible, title, cat, taken, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const options = visible ? ingredientOptions(cat, taken, query) : [];
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheet visible={visible} title={title} onClose={close}>
      <View style={{ gap: 8 }}>
        <SearchField value={query} onChange={setQuery} label="Search ingredients" placeholder="Search ingredients" />
        {options.map((o) => (
          <Tap
            key={o.k}
            onPress={() => {
              setQuery('');
              onPick(o.k);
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
