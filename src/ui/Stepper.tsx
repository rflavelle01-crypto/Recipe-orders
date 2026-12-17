import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Tap } from './Tap';
import { Text } from './Text';
import { colour, font, minTarget } from './tokens';

type Props = {
  value: ReactNode;
  /** The group's label, e.g. "Recipe makes 2 servings". */
  label: string;
  lessLabel: string;
  moreLabel: string;
  onLess: () => void;
  onMore: () => void;
  lessDisabled?: boolean;
  moreDisabled?: boolean;
};

/** The pill stepper: − value +, each button a 44 px target with a 30 px white circle. */
export function Stepper({ value, label, lessLabel, moreLabel, onLess, onMore, lessDisabled, moreDisabled }: Props) {
  const btn = (text: string, a11y: string, onPress: () => void, disabled?: boolean) => (
    <Tap accessibilityLabel={a11y} onPress={onPress} disabled={disabled} style={{ width: minTarget, height: minTarget, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}>
      <View aria-hidden style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 17 }}>{text}</Text>
      </View>
    </Tap>
  );
  return (
    <View role="group" aria-label={label} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colour.background, borderRadius: 22 }}>
      {btn('−', lessLabel, onLess, lessDisabled)}
      {typeof value === 'object' ? value : <Text style={{ minWidth: 24, textAlign: 'center', fontFamily: font.semibold }}>{value}</Text>}
      {btn('+', moreLabel, onMore, moreDisabled)}
    </View>
  );
}
