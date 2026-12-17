import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineNote } from './OfflineNote';
import { colour } from './tokens';

type Props = {
  header: ReactNode;
  children?: ReactNode;
  actionBar?: ReactNode;
};

/** Header, scrolling content (20 px side padding), then the action bar. */
export function Screen({ header, children, actionBar }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colour.background, paddingTop: insets.top }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        {header}
        <ScrollView role="main" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 4, paddingHorizontal: 20, paddingBottom: 24 }}>
          <OfflineNote />
          {children}
        </ScrollView>
        {actionBar}
      </View>
    </View>
  );
}
