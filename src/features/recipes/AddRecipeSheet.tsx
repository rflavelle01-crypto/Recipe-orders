import { View } from 'react-native';

import { useRecipes } from '@/recipes/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

// "Paste a link" and "Photo of a cookbook page" join this list with recipe import (milestone 7).
const OPTIONS = [{ id: 'own', mark: 'Aa', title: 'Write your own', sub: 'Family recipes and favourites' }] as const;

export function AddRecipeSheet() {
  const visible = useRecipes((s) => s.sheet === 'add');
  const { closeSheet, writeOwn } = useRecipes();
  return (
    <BottomSheet visible={visible} title="Add a recipe" onClose={closeSheet}>
      <View style={{ gap: 8 }}>
        {OPTIONS.map((o) => (
          <Tap key={o.id} onPress={writeOwn} style={{ minHeight: 64, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View aria-hidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colour.errorTint, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colour.primary, fontFamily: font.bold }}>{o.mark}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: font.semibold }}>{o.title}</Text>
              <Text style={{ fontSize: 13, color: colour.muted }}>{o.sub}</Text>
            </View>
          </Tap>
        ))}
      </View>
    </BottomSheet>
  );
}
