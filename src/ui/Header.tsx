import type { ReactNode } from 'react';
import { View } from 'react-native';

import { BackIcon, PlusIcon } from './icons';
import { Tap } from './Tap';
import { Eyebrow, Text } from './Text';
import { colour, font, minTarget } from './tokens';

type Props = {
  eyebrow: string;
  title: string;
  back?: { label: string; onPress: () => void };
  onNew?: () => void;
  /** Extra content under the title row, e.g. the Plan step bar. */
  children?: ReactNode;
};

export function Header({ eyebrow, title, back, onNew, children }: Props) {
  return (
    <View role="banner" style={{ paddingTop: 18, paddingHorizontal: 20, paddingBottom: 8, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {back ? (
          <Tap
            accessibilityLabel={back.label}
            onPress={back.onPress}
            style={{ width: minTarget, height: minTarget, borderRadius: 22, borderWidth: 1, borderColor: colour.iconButtonBorder, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <BackIcon color={colour.ink} />
          </Tap>
        ) : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Eyebrow>{eyebrow}</Eyebrow>
          <Text
            role="heading"
            aria-level={1}
            numberOfLines={1}
            style={{ fontFamily: font.display, fontSize: 28, lineHeight: 31 }}
          >
            {title}
          </Text>
        </View>
        {onNew ? (
          <Tap
            onPress={onNew}
            style={{ minHeight: minTarget, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colour.primary, flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <PlusIcon color={colour.surface} />
            <Text style={{ color: colour.surface, fontFamily: font.semibold, fontSize: 14 }}>New</Text>
          </Tap>
        ) : null}
      </View>
      {children}
    </View>
  );
}
