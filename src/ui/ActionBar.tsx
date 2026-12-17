import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useChrome } from './chrome';
import { ArrowIcon } from './icons';
import { Tap } from './Tap';
import { Text } from './Text';
import { colour, font } from './tokens';

export type Action = { label: string; onPress?: () => void; disabled?: boolean };

type Props = {
  primary: Action & {
    /** Dark button (recipe editor) instead of brand orange. */
    dark?: boolean;
    /** Hide the arrow (recipe editor). */
    noArrow?: boolean;
  };
  secondary?: Action;
};

/** One primary action per screen, above the tab bar. Secondary sits left in outline style. */
export function ActionBar({ primary, secondary }: Props) {
  const focused = useIsFocused();
  const setActionBar = useChrome((s) => s.setActionBar);
  useEffect(() => {
    if (!focused) return;
    setActionBar(true);
    return () => setActionBar(false);
  }, [focused, setActionBar]);

  const disabled = !!primary.disabled;
  const bg = disabled ? colour.disabledBg : primary.dark ? colour.ink : colour.primary;
  const fg = disabled ? colour.muted : colour.surface;
  return (
    <View style={{ paddingVertical: 10, paddingHorizontal: 20, backgroundColor: colour.surface, borderTopWidth: 1, borderTopColor: colour.border, flexDirection: 'row', gap: 8 }}>
      {secondary ? (
        <Tap
          onPress={secondary.onPress}
          disabled={secondary.disabled}
          style={{ minHeight: 52, paddingHorizontal: 16, borderRadius: 26, borderWidth: 1.5, borderColor: colour.outline, backgroundColor: colour.surface, justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: font.semibold }}>{secondary.label}</Text>
        </Tap>
      ) : null}
      <Tap
        onPress={primary.onPress}
        disabled={disabled}
        style={{ flex: 1, minHeight: 52, borderRadius: 26, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <Text style={{ fontFamily: font.semibold, fontSize: 16, color: fg }}>{primary.label}</Text>
        {!disabled && !primary.noArrow ? <ArrowIcon color={fg} /> : null}
      </Tap>
    </View>
  );
}
