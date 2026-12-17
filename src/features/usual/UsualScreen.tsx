import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';

// Shell only: the real screen arrives in milestone 4.
export function UsualScreen() {
  return (
    <Screen header={<Header eyebrow={'Your standards'} title="Usual week" />}>
      <Placeholder milestone={4} />
    </Screen>
  );
}
