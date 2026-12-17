import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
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

/** iOS "Reduce Motion": sheets appear without sliding. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/** Bottom sheet: handle, title, close button, scrim that closes on tap. */
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  return (
    // On web the sheet appears and goes at once, as in the prototype: a closing animation keeps the
    // focus trap alive for 300 ms and swallows typing in the screen underneath.
    // On web the Modal itself is the dialog element, so it carries the sheet's title as its name.
    <Modal visible={visible} transparent animationType={Platform.OS === 'web' || reduceMotion ? 'none' : 'slide'} onRequestClose={onClose} {...({ 'aria-label': title } as object)}>
      <View style={{ flex: 1, backgroundColor: colour.scrim, justifyContent: 'flex-end' }}>
        {/* The scrim: a tap outside closes, as the Close button does. Hidden from screen readers. */}
        <Pressable
          aria-hidden
          focusable={false}
          tabIndex={-1}
          importantForAccessibility="no"
          onPress={onClose}
          style={{ flex: 1, minHeight: 60 }}
        />
        <View
          // Native: this view is the dialog. Web: the Modal above is.
          role={Platform.OS === 'web' ? undefined : 'dialog'}
          aria-modal={Platform.OS === 'web' ? undefined : true}
          aria-label={Platform.OS === 'web' ? undefined : title}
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
