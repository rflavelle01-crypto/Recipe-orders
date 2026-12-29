import { View } from 'react-native';

import { useRecipes } from '@/recipes/store';
import { unsavedLine, unsavedTitle } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

export function UnsavedSheet() {
  const visible = useRecipes((s) => s.sheet === 'unsaved' && !!s.draft);
  const { draft, closeSheet, unsavedSave, unsavedDiscard } = useRecipes();
  if (!draft) return null;
  return (
    <BottomSheet visible={visible} title={unsavedTitle(draft)} onClose={closeSheet}>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{unsavedLine(draft)}</Text>
        <SheetButton label={draft.id ? 'Save changes' : 'Add recipe'} onPress={() => void unsavedSave()} />
        <SheetButton kind="danger" label="Discard changes" onPress={unsavedDiscard} />
        <SheetButton kind="text" label="Keep editing" onPress={closeSheet} />
      </View>
    </BottomSheet>
  );
}
