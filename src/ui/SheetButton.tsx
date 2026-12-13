import { Tap } from './Tap';
import { Text } from './Text';
import { colour, font } from './tokens';

type Kind = 'primary' | 'outline' | 'danger' | 'text';

/** Full-width buttons inside sheets, styled as in the prototype's unsaved-changes sheet. */
export function SheetButton({ label, onPress, kind = 'primary', disabled, accessibilityLabel }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean; accessibilityLabel?: string }) {
  const style = {
    primary: { backgroundColor: disabled ? colour.disabledBg : colour.primary, minHeight: 52, borderRadius: 26 },
    outline: { backgroundColor: colour.surface, borderWidth: 1.5, borderColor: colour.outline, minHeight: 52, borderRadius: 26 },
    danger: { backgroundColor: colour.surface, borderWidth: 1.5, borderColor: colour.error, minHeight: 52, borderRadius: 26 },
    text: { minHeight: 48, borderRadius: 24 },
  }[kind];
  const fg = kind === 'primary' ? (disabled ? colour.muted : colour.surface) : kind === 'danger' ? colour.error : colour.ink;
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityLabel={accessibilityLabel} style={[{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, style]}>
      <Text style={{ fontFamily: font.semibold, fontSize: kind === 'text' ? 15 : 16, color: fg }}>{label}</Text>
    </Tap>
  );
}
