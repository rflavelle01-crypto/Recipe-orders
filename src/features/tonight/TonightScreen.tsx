import { formatLong, todayIn } from '@/domain/dates';
import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';

// Shell only: the real screen arrives in milestone 6.
export function TonightScreen() {
  return (
    <Screen header={<Header eyebrow={`Tonight · ${formatLong(todayIn())}`} title="Nothing planned" />}>
      <Placeholder milestone={6} />
    </Screen>
  );
}
