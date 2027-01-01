import { View } from 'react-native';

import { useRecipes } from '@/recipes/store';
import { ComingSoon } from '@/soon/ComingSoon';
import { cookbookPhotos } from '@/soon/ready';
import { BottomSheet } from '@/ui/BottomSheet';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/** "Add a recipe": three ways in (prototype order), the photo coming soon for now (agreed). */
export function AddRecipeSheet() {
  const visible = useRecipes((s) => s.sheet === 'add');
  const { closeSheet, writeOwn, openLink, openPhoto } = useRecipes();
  const options = [
    { id: 'link', mark: 'URL', title: 'Paste a link', sub: 'From any recipe website', go: openLink },
    ...(cookbookPhotos.ready ? [{ id: 'photo', mark: 'IMG', title: 'Photo of a cookbook page', sub: 'We read the ingredients and method', go: openPhoto }] : []),
    { id: 'own', mark: 'Aa', title: 'Write your own', sub: 'Family recipes and favourites', go: writeOwn },
  ];
  return (
    <BottomSheet visible={visible} title="Add a recipe" onClose={closeSheet}>
      <View style={{ gap: 8 }}>
        {options.map((o) => (
          <Tap key={o.id} onPress={o.go} style={{ minHeight: 64, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View aria-hidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colour.errorTint, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colour.primary, fontFamily: font.bold }}>{o.mark}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: font.semibold }}>{o.title}</Text>
              <Text style={{ fontSize: 13, color: colour.muted }}>{o.sub}</Text>
            </View>
          </Tap>
        ))}
        {cookbookPhotos.ready ? null : <ComingSoon feature="cookbook_photo" title="Photo of a cookbook page" />}
      </View>
    </BottomSheet>
  );
}
