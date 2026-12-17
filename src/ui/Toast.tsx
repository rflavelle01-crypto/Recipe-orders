import { View } from 'react-native';

import { ACTION_BAR_HEIGHT, useChrome } from './chrome';
import { Tap } from './Tap';
import { Text } from './Text';
import { useToast } from './toast';
import { colour, font } from './tokens';

/**
 * The one toast host. A polite live region that's always mounted, so screen
 * readers announce each new message. Sits above the action bar if there is one.
 */
export function ToastHost() {
  const { text, undo, runUndo } = useToast();
  const actionBar = useChrome((s) => s.actionBar);
  return (
    <View
      role="status"
      aria-live="polite"
      accessibilityLiveRegion="polite"
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: '100%', marginBottom: (actionBar ? ACTION_BAR_HEIGHT : 0) + 8, zIndex: 5 }}
    >
      {text ? (
        <View style={{ backgroundColor: colour.ink, borderRadius: 14, paddingVertical: 4, paddingRight: 6, paddingLeft: 16, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, paddingVertical: 10, color: colour.surface, fontSize: 14, fontFamily: font.medium }}>{text}</Text>
          {undo ? (
            <Tap onPress={runUndo} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
              <Text style={{ color: colour.toastAccent, fontFamily: font.bold, fontSize: 14 }}>Undo</Text>
            </Tap>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
