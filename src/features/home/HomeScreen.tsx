import { View } from 'react-native';

import { DEMO } from '@/data/mode';
import { formatLong, todayIn } from '@/domain/dates';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';

// Shell only: the real screen arrives in milestone 6.
export function HomeScreen() {
  return (
    <Screen header={<Header eyebrow={formatLong(todayIn())} title="Home" />}>
      <View style={{ gap: 24 }}>
        <Placeholder milestone={6} />
        {DEMO ? null : <HouseholdSection />}
      </View>
    </Screen>
  );
}
