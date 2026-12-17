import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon } from './icons';
import { Tap } from './Tap';
import { Text } from './Text';
import { colour, font, minTarget, radius } from './tokens';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Bottom sheet: handle, title, close button, scrim that closes on tap. */
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    // On web the sheet appears and goes at once, as in the prototype: a closing animation keeps the
    // focus trap alive for 300 ms and swallows typing in the screen underneath.
    <Modal visible={visible} transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colour.scrim, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close"
          focusable={false}
          tabIndex={-1}
          importantForAccessibility="no"
          onPress={onClose}
          style={{ flex: 1, minHeight: 60 }}
        />
        <View
          role="dialog"
          aria-modal
          aria-label={title}
          accessibilityViewIsModal
          style={{ backgroundColor: colour.background, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, maxHeight: '90%', width: '100%', maxWidth: 600, alignSelf: 'center' }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 26 + insets.bottom, gap: 10 }}>
            <View aria-hidden style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colour.outline }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text role="heading" aria-level={2} style={{ flex: 1, fontFamily: font.display, fontSize: 22 }}>{title}</Text>
              <Tap
                accessibilityLabel="Close"
                onPress={onClose}
                style={{ width: minTarget, height: minTarget, borderRadius: 22, borderWidth: 1, borderColor: colour.iconButtonBorder, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
              >
                <CloseIcon color={colour.ink} />
              </Tap>
            </View>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
