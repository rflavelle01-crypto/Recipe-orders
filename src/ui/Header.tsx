import type { ReactNode } from 'react';
import { View } from 'react-native';

import { BackIcon, PlusIcon } from './icons';
import { Tap } from './Tap';
import { Eyebrow, Text } from './Text';
import { colour, font, minTarget } from './tokens';

type Props = {
  /** Only when it adds something: a date, a step, a count. */
  eyebrow?: string;
  title: string;
  back?: { label: string; onPress: () => void };
  onNew?: () => void;
  /** Extra content under the title row, e.g. the Plan step bar. */
  children?: ReactNode;
};

export function Header({ eyebrow, title, back, onNew, children }: Props) {
  return (
    <View role="banner" style={{ paddingTop: back ? 4 : 16, paddingHorizontal: 20, paddingBottom: 10, gap: 2 }}>
      {back ? (
        <Tap accessibilityLabel={back.label} onPress={back.onPress} style={{ minHeight: minTarget, marginLeft: -8, paddingRight: 12, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <BackIcon color={colour.primary} />
          <Text style={{ fontSize: 17, color: colour.primary }}>Back</Text>
        </Tap>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
          <Text role="heading" aria-level={1} numberOfLines={2} style={{ fontFamily: font.display, fontSize: 32, lineHeight: 38 }}>
            {title}
          </Text>
        </View>
        {onNew ? (
          <Tap accessibilityLabel="New" onPress={onNew} style={{ width: minTarget, height: minTarget, borderRadius: 22, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}>
            <PlusIcon color={colour.primary} />
          </Tap>
        ) : null}
      </View>
      {children}
    </View>
  );
}
