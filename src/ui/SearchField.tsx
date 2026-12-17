import { TextInput, View } from 'react-native';

import { SearchIcon } from './icons';
import { colour, font, inputFontSize } from './tokens';

/** Search box with a magnifier: the label is for screen readers (the prototype hides it visually). */
export function SearchField({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <View style={{ justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 14, zIndex: 1 }} pointerEvents="none">
        <SearchIcon color={colour.muted} />
      </View>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colour.muted}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="search"
        enterKeyHint="search"
        style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colour.outline, backgroundColor: colour.surface, paddingLeft: 42, paddingRight: 14, fontSize: inputFontSize, fontFamily: font.body, color: colour.ink }}
      />
    </View>
  );
}
