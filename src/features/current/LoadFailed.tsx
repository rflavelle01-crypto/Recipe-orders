import { View } from 'react-native';

import { CURRENT_LOAD_FAILED, useCurrent } from '@/current/store';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

/** This week couldn't load: say so, and offer to try again. */
export function LoadFailed() {
  return (
    <View style={{ gap: 12 }}>
      <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{CURRENT_LOAD_FAILED}</Text>
      <SheetButton kind="outline" label="Try again" onPress={() => void useCurrent.getState().load(true)} />
    </View>
  );
}
