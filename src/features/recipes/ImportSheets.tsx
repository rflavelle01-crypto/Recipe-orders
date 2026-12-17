import { TextInput, View } from 'react-native';

import { URL_HELP } from '@/domain';
import { useRecipes } from '@/recipes/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { CameraIcon } from '@/ui/icons';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour, font, inputFontSize } from '@/ui/tokens';

/** Why the last import failed, with the button below as the retry. */
function ImportError() {
  const err = useRecipes((s) => s.importErr);
  return err ? (
    <Text role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 }}>{err}</Text>
  ) : null;
}

/** "Import from a link". */
export function LinkSheet() {
  const visible = useRecipes((s) => s.sheet === 'link');
  const { importUrl, urlErr, importing, setUrl, importLink, closeSheet } = useRecipes();
  return (
    <BottomSheet visible={visible} title="Import from a link" onClose={closeSheet}>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{"We'll pull out the ingredients. You check them before saving."}</Text>
        <Text nativeID="url-label" style={{ fontSize: 13, fontFamily: font.semibold }}>Recipe link</Text>
        <TextInput
          nativeID="url"
          accessibilityLabelledBy="url-label"
          aria-labelledby="url-label"
          aria-invalid={!!urlErr}
          aria-describedby="url-help"
          value={importUrl}
          onChangeText={setUrl}
          onSubmitEditing={importLink}
          placeholder="https://…"
          placeholderTextColor={colour.muted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="url"
          inputMode="url"
          textContentType="URL"
          style={{ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, paddingHorizontal: 14, fontSize: inputFontSize, fontFamily: font.body, color: colour.ink, borderWidth: urlErr ? 2 : 1, borderColor: urlErr ? colour.error : colour.checkboxBorder }}
        />
        <Text nativeID="url-help" style={{ fontSize: 13, lineHeight: 18, color: urlErr ? colour.error : colour.muted, fontFamily: urlErr ? font.semibold : font.body }}>{urlErr || URL_HELP}</Text>
        <ImportError />
        <SheetButton label={importing ? 'Importing…' : 'Import recipe'} disabled={importing} onPress={importLink} />
      </View>
    </BottomSheet>
  );
}

/** "From a cookbook". */
export function PhotoSheet() {
  const visible = useRecipes((s) => s.sheet === 'photo');
  const { importing, importPhoto, closeSheet } = useRecipes();
  return (
    <BottomSheet visible={visible} title="From a cookbook" onClose={closeSheet}>
      <View style={{ gap: 12 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>{"Photograph the recipe page in your cookbook. Lay the page flat in good light. We'll read it and you check the amounts."}</Text>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ height: 140, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#A9AFA9', backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}>
          <CameraIcon color={colour.muted} />
        </View>
        <ImportError />
        <SheetButton label={importing ? 'Reading the page…' : 'Take or choose a photo'} disabled={importing} onPress={importPhoto} />
      </View>
    </BottomSheet>
  );
}
